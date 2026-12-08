-- La Rural · Flota — etapa 7: se cierran las escrituras directas que quedaban, ajustes vinculados al cierre y reinicio de la demo.
-- Pegar completo en Supabase > SQL Editor > Run. Se puede correr más de una vez. Correr DESPUÉS de schema.sql, permisos.sql y etapa3 a etapa6.sql
-- (y de nuevo después si alguna vez se vuelve a correr schema.sql, permisos.sql o etapa6.sql, que recrean permisos viejos).
--
-- Qué cambia:
--  1) closures, adjustments, decisions, maintenance_logs, rains, absences, vehicles, vehicle_costs, maintenances, equipment, establishments,
--     config, task_types y profiles pierden la política admin_all y los permisos insert, update, delete y truncate para authenticated y anon.
--     Administración sigue leyendo todo (política admin_read) y escribe solo por las funciones security definer.
--  2) Disparadores: closures y maintenance_logs rechazan update y delete; adjustments rechaza delete.
--  3) Función nueva create_adjustment (solo administración) y reset_demo_data (reinicio de la demo, solo administración).
--  4) Al final, una verificación que falla con un mensaje claro si alguna tabla pública todavía permite insert, update o delete
--     a authenticated o anon, o si quedan políticas de escritura en las tablas de este archivo.

-- ───────── 1) Políticas y permisos ─────────
do $$
declare t text; p record;
begin
  foreach t in array array['closures','adjustments','decisions','maintenance_logs','rains','absences','vehicles','vehicle_costs','maintenances',
    'equipment','establishments','config','task_types','profiles'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists admin_all on %I', t);
    execute format('drop policy if exists admin_read on %I', t);
    execute format('create policy admin_read on %I for select to authenticated using (public.my_role()=''admin'')', t);
    -- Cualquier otra política que no sea de lectura también se va (no hacen falta: ya no hay permiso de escritura).
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t and cmd <> 'SELECT' loop
      execute format('drop policy if exists %I on %I', p.policyname, t);
    end loop;
    execute format('revoke insert, update, delete, truncate on %I from authenticated, anon', t);
  end loop;
end $$;

-- ───────── 2) Disparadores de solo-agregar ─────────
-- Solo el reinicio de la demo (reset_demo_data) puede saltearlos, y lo hace dentro de su propia transacción.
create or replace function public.guard_immutable() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('app.demo_reset', true), '') = 'on' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  raise exception '% no admite % (registro histórico: solo se agregan filas)', tg_table_name, case tg_op when 'DELETE' then 'borrar' else 'modificar' end;
end $$;
revoke all on function public.guard_immutable() from public, anon, authenticated;

drop trigger if exists closures_immutable on closures;
create trigger closures_immutable before update or delete on closures for each row execute function public.guard_immutable();
drop trigger if exists maintenance_logs_immutable on maintenance_logs;
create trigger maintenance_logs_immutable before update or delete on maintenance_logs for each row execute function public.guard_immutable();
drop trigger if exists adjustments_no_delete on adjustments;
create trigger adjustments_no_delete before delete on adjustments for each row execute function public.guard_immutable();

-- ───────── 3) Ajustes vinculados al cierre ─────────
create index if not exists adjustments_vehicle_idx on adjustments(vehicle_id);

create or replace function public.create_adjustment(p_cmd text, p_hash text, p_closure text, p_vehicle text, p_amount numeric, p_reason text, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; cl closures%rowtype; problem text; msg text; new_rev bigint; payload jsonb; adj_id text;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para cargar ajustes.'); end if;
  payload := jsonb_build_object('closure', p_closure, 'vehicle', p_vehicle, 'amount', p_amount, 'reason', p_reason);
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  select * into cl from closures where id = p_closure;
  if role_ <> 'admin' then problem := 'Solo Administración puede cargar ajustes.';
  elsif cl.id is null then problem := 'El cierre no existe: un ajuste siempre se vincula a un mes ya cerrado.';
  elsif not exists (select 1 from vehicles where id = p_vehicle) then problem := 'El vehículo no existe.';
  elsif p_amount is null or p_amount = 0 then problem := 'El monto del ajuste no puede ser 0.';
  elsif coalesce(btrim(p_reason), '') = '' then problem := 'El motivo es obligatorio.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'ajuste-crear', 'Ajuste', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_rev := c.rev + 1; adj_id := 'AJ-' || substr(md5(p_cmd), 1, 10);
  msg := 'Ajuste pendiente cargado para ' || (select name from vehicles where id = p_vehicle) || ', vinculado al cierre de ' || cl.month || '. El mes cerrado no se modificó.';
  insert into adjustments(id, closure_id, vehicle_id, amount, reason, status, created_by) values (adj_id, cl.id, p_vehicle, p_amount, btrim(p_reason), 'pendiente', me);
  perform public._log_cmd(p_cmd, 'ajuste-crear', 'Ajuste', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect, reason)
    values (p_cmd, 'Ajuste', adj_id, '—', 'pendiente', msg, btrim(p_reason));
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev, 'adjustment_id', adj_id);
end $$;

-- ───────── 4) Reinicio de la demo (solo administración) ─────────
-- Borra salidas, facturación, cierres, ajustes, comandos, eventos, propuestas, decisiones, traslados, lluvias, ausencias y mantenimientos hechos,
-- y vuelve a cargar los datos de ejemplo con _seed_demo() (se crea en seed.sql: correrlo una vez antes de usar el botón).
-- No toca vehículos, equipos, establecimientos, tareas, configuración ni usuarios.
create or replace function public.reset_demo_data(p_cmd text, p_hash text, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; problem text; msg text; new_rev bigint; pl jsonb;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para reiniciar los datos de ejemplo.'); end if;
  pl := jsonb_build_object('demo', 'reset');
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  if role_ <> 'admin' then problem := 'Solo Administración puede reiniciar los datos de ejemplo.';
  elsif to_regprocedure('public._seed_demo()') is null then problem := 'Falta correr supabase/seed.sql en la base: todavía no se puede reiniciar.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'datos-reinicio', 'Datos', null, pl, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  perform set_config('app.demo_reset', 'on', true);  -- vale solo dentro de esta transacción
  delete from adjustments;
  delete from closures;       -- antes que las salidas: sin cierre, el mes ya no es de solo lectura
  delete from decisions;
  delete from domain_events;
  delete from commands;
  delete from proposals;
  delete from equipment_transfers;
  delete from trip_billing;
  delete from trips;
  delete from rains;
  delete from absences;
  delete from maintenance_logs;
  update config set rev = 5 where id = 1;
  perform public._seed_demo();
  perform set_config('app.demo_reset', 'off', true);
  new_rev := 6; msg := 'Datos de ejemplo reiniciados: se volvió a cargar la demo.';
  perform public._log_cmd(p_cmd, 'datos-reinicio', 'Datos', null, pl, p_hash, 'aplicado', new_rev, msg);
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── 5) Permisos de las funciones nuevas ─────────
revoke all on function public.create_adjustment(text,text,text,text,numeric,text,timestamptz) from public, anon;
grant execute on function public.create_adjustment(text,text,text,text,numeric,text,timestamptz) to authenticated;
revoke all on function public.reset_demo_data(text,text,timestamptz) from public, anon;
grant execute on function public.reset_demo_data(text,text,timestamptz) to authenticated;

-- ───────── 6) Verificación ─────────
do $$
declare r record; bad text := ''; pol text := '';
begin
  for r in
    select c.relname, ro.rol, o.op from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('authenticated'), ('anon')) as ro(rol)
      cross join (values ('insert'), ('update'), ('delete')) as o(op)
    where n.nspname = 'public' and c.relkind in ('r', 'p') and has_table_privilege(ro.rol, c.oid, o.op)
    order by c.relname, ro.rol, o.op
  loop
    bad := bad || E'\n  - ' || r.relname || ': ' || r.rol || ' puede ' || r.op;
  end loop;
  select string_agg(tablename || '.' || policyname || ' (' || cmd || ')', ', ') into pol from pg_policies
    where schemaname = 'public' and cmd <> 'SELECT'
      and tablename in ('closures','adjustments','decisions','maintenance_logs','rains','absences','vehicles','vehicle_costs','maintenances','equipment','establishments','config','task_types','profiles');
  if pol is not null then bad := bad || E'\n  - quedan políticas de escritura: ' || pol; end if;
  if has_function_privilege('anon', 'public.create_adjustment(text,text,text,text,numeric,text,timestamptz)', 'execute')
    or has_function_privilege('anon', 'public.reset_demo_data(text,text,timestamptz)', 'execute') then
    bad := bad || E'\n  - anon puede ejecutar funciones de escritura';
  end if;
  if bad <> '' then
    raise exception E'Verificación de etapa7 fallida: todavía se puede escribir directo en la base:%', bad;
  end if;
  raise notice 'etapa7: ninguna tabla pública permite insert, update ni delete directos a authenticated ni a anon.';
end $$;
