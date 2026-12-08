-- La Rural · Flota — etapa 6: permisos endurecidos (RLS) y todas las escrituras dentro de la base.
-- Pegar completo en Supabase > SQL Editor > Run. Se puede correr más de una vez. Correr DESPUÉS de schema.sql, permisos.sql y etapa3/4/5.sql
-- (y de nuevo después si alguna vez se vuelve a correr schema.sql o permisos.sql, que recrean los permisos viejos).
--
-- Qué cambia:
--  1) Se eliminan las políticas que dejaban escribir directo: vet_insert, vet_update, vet_billing_write, mos_insert, mos_update,
--     own_command, own_event, mos_transfers, mos_prop_upd (y las de mostrador sobre lluvias, establecimientos y decisiones).
--  2) trips, trip_billing, commands, domain_events, equipment_transfers y proposals quedan de solo lectura para el cliente (incluida
--     administración): escriben únicamente las funciones security definer. Las lecturas se mantienen igual.
--  3) Trigger: un mes que figura en closures es de solo lectura (insert, update y delete) en trips y trip_billing.
--  4) Funciones nuevas con el mismo patrón que close_trip: start_trip, add_rain, save_vehicle, register_maintenance,
--     save_establishment, set_equip_status, resolve_adjustment, save_config, resolve_exception, load_demo_data.
--  5) Todas las funciones privilegiadas: search_path fijo, sin permiso para public ni anon, execute solo para authenticated
--     (las internas, ni siquiera eso). Al final se verifica y, si algo no cumple, falla con un mensaje.

-- ───────── 1) Políticas ─────────
drop policy if exists vet_insert on trips;
drop policy if exists vet_update on trips;
drop policy if exists vet_billing_write on trip_billing;
drop policy if exists mos_insert on trips;
drop policy if exists mos_update on trips;
drop policy if exists own_command on commands;
drop policy if exists own_event on domain_events;
drop policy if exists mos_transfers on equipment_transfers;
drop policy if exists mos_prop_upd on proposals;
drop policy if exists mos_rains on rains;
drop policy if exists mos_est_ins on establishments;
drop policy if exists mos_est_upd on establishments;
drop policy if exists mos_dec_ins on decisions;

do $$
declare t text;
begin
  foreach t in array array['trips','trip_billing','commands','domain_events','equipment_transfers','proposals'] loop
    execute format('drop policy if exists admin_all on %I', t);
    execute format('drop policy if exists admin_read on %I', t);
    execute format('create policy admin_read on %I for select to authenticated using (public.my_role()=''admin'')', t);
    execute format('revoke insert, update, delete, truncate on %I from authenticated, anon', t);
  end loop;
end $$;
revoke all on all tables in schema public from anon;
-- Lecturas que se mantienen (ya existen): staff_read (vet y mostrador ven flota y calendario), vet_billing_read (el veterinario ve solo la
-- facturación de sus salidas), own_command_read, own_profile. Mostrador no tiene lectura de trip_billing, vehicle_costs ni maintenance_logs.

-- ───────── 2) Mes cerrado = solo lectura ─────────
create or replace function public.guard_closed_month() returns trigger
language plpgsql security definer set search_path = public as $$
declare ts_old timestamptz; ts_new timestamptz; m_old text; m_new text;
begin
  if tg_op <> 'INSERT' then
    if tg_table_name = 'trips' then ts_old := old.start_at; else select start_at into ts_old from trips where id = old.trip_id; end if;
  end if;
  if tg_op <> 'DELETE' then
    if tg_table_name = 'trips' then ts_new := new.start_at; else select start_at into ts_new from trips where id = new.trip_id; end if;
  end if;
  m_old := to_char(ts_old at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM');
  m_new := to_char(ts_new at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM');
  if exists (select 1 from closures where month in (coalesce(m_old, '-'), coalesce(m_new, '-'))) then
    raise exception 'Ese mes está cerrado: las salidas y la facturación son de solo lectura.' using errcode = 'check_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists trips_closed_month on trips;
create trigger trips_closed_month before insert or update or delete on trips for each row execute function public.guard_closed_month();
drop trigger if exists trip_billing_closed_month on trip_billing;
create trigger trip_billing_closed_month before insert or update or delete on trip_billing for each row execute function public.guard_closed_month();

-- ───────── 3) Ayudante común ─────────
create or replace function public._cmd_replay(p_cmd text, p_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare prev commands%rowtype;
begin
  select * into prev from commands where id = p_cmd and status = 'aplicado';
  if not found then return null; end if;
  if prev.hash <> p_hash then return jsonb_build_object('ok', false, 'message', 'El id de comando ' || p_cmd || ' ya se usó con otros datos: se rechaza sin cambios.'); end if;
  return jsonb_build_object('ok', true, 'replay', true, 'message', prev.message || ' (Comando repetido: no se duplicó nada.)');
end $$;

-- ───────── 4) Iniciar salida ─────────
create or replace function public.start_trip(p_cmd text, p_hash text, p_trip text, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; t trips%rowtype; problem text; msg text; new_rev bigint; payload jsonb;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para iniciar la salida.'); end if;
  payload := jsonb_build_object('trip', p_trip);
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  select * into t from trips where id = p_trip for update;
  if t.id is null then problem := 'La salida no existe.';
  elsif role_ not in ('admin','vet') or (role_ = 'vet' and t.vet_id <> me) then problem := 'Solo podés mover tus propias salidas.';
  elsif exists (select 1 from closures where month = to_char(t.start_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM')) then problem := 'Ese mes está cerrado: es de solo lectura.';
  elsif t.status <> 'Confirmada' then problem := 'Solo una salida Confirmada puede pasar a En curso.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'salir', 'Salida', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_rev := c.rev + 1; msg := 'Salida ' || t.id || ' en curso.';
  update trips set status = 'En curso', rev = rev + 1 where id = t.id;
  perform public._log_cmd(p_cmd, 'salir', 'Salida', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect) values (p_cmd, 'Salida', t.id, 'Confirmada', 'En curso', 'Salió de la veterinaria');
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Cargar lluvia ─────────
create or replace function public.add_rain(p_cmd text, p_hash text, p_partido text, p_mm numeric, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; problem text; msg text; new_rev bigint; payload jsonb;
  rid text := 'r' || substr(md5(random()::text || clock_timestamp()::text), 1, 8);
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para cargar lluvia.'); end if;
  payload := jsonb_build_object('partido', p_partido, 'mm', p_mm);
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  if role_ not in ('admin','mostrador') then problem := 'Tu rol no puede cargar lluvia.';
  elsif not (coalesce(p_mm, 0) > 0) then problem := 'Los milímetros tienen que ser más de 0.';
  elsif not exists (select 1 from establishments where partido = p_partido) then problem := 'Ese partido no existe.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'cargar-lluvia', 'Lluvia', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_rev := c.rev + 1;
  msg := 'Lluvia de ' || p_mm || ' mm en ' || p_partido || ': tierra intransitable para 4x2 por ' || c.rain_hours || ' h.';
  insert into rains(id, partido, at, mm, actor) values (rid, p_partido, p_now, p_mm, me);
  perform public._log_cmd(p_cmd, 'cargar-lluvia', 'Lluvia', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect) values (p_cmd, 'Lluvia', rid, '—', 'Cargada', 'Tierra de ' || p_partido || ' bloqueada para 4x2');
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Ficha de vehículo ─────────
create or replace function public.save_vehicle(p_cmd text, p_hash text, p_vehicle jsonb, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; o vehicles%rowtype; nv vehicles%rowtype; x record; hard text[];
  problem text; msg text; new_rev bigint; payload jsonb; vid text := p_vehicle->>'id';
  roads text[] := array(select jsonb_array_elements_text(coalesce(p_vehicle->'allowed_roads', '[]'::jsonb)));
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para editar vehículos.'); end if;
  payload := p_vehicle;
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  if role_ <> 'admin' then problem := 'Tu rol no puede editar vehículos.';
  elsif coalesce(vid, '') = '' or coalesce(trim(p_vehicle->>'name'), '') = '' or coalesce(trim(p_vehicle->>'plate'), '') = '' then problem := 'Poné nombre y patente.';
  elsif (p_vehicle->>'traction') not in ('4x2','4x4') or (p_vehicle->>'status') not in ('Disponible','En taller','Fuera de servicio') then problem := 'Tracción o estado inválidos.';
  elsif not (coalesce((p_vehicle->>'km')::numeric, -1) >= 0) or not (coalesce((p_vehicle->>'l100')::numeric, 0) > 0) or coalesce((p_vehicle->>'daily')::numeric, 0) < 0 then problem := 'Revisá los kilómetros, el consumo y el costo diario.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'editar-vehiculo', 'Vehículo', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  select * into o from vehicles where id = vid for update;
  if o.id is null then
    insert into vehicles(id, name, plate, model, traction, km, l100, fixed_equip, status, allowed_roads, workshop_until, status_note)
      values (vid, p_vehicle->>'name', p_vehicle->>'plate', coalesce(p_vehicle->>'model', ''), p_vehicle->>'traction', (p_vehicle->>'km')::numeric, (p_vehicle->>'l100')::numeric,
        coalesce(p_vehicle->>'fixed_equip', ''), p_vehicle->>'status', roads, nullif(p_vehicle->>'workshop_until', '')::timestamptz, nullif(p_vehicle->>'status_note', ''));
  else
    update vehicles set name = p_vehicle->>'name', plate = p_vehicle->>'plate', model = coalesce(p_vehicle->>'model', ''), traction = p_vehicle->>'traction',
      km = (p_vehicle->>'km')::numeric, l100 = (p_vehicle->>'l100')::numeric, fixed_equip = coalesce(p_vehicle->>'fixed_equip', ''), status = p_vehicle->>'status',
      allowed_roads = roads, workshop_until = nullif(p_vehicle->>'workshop_until', '')::timestamptz, status_note = nullif(p_vehicle->>'status_note', ''), rev = rev + 1
      where id = vid;
  end if;
  insert into vehicle_costs(vehicle_id, daily) values (vid, coalesce((p_vehicle->>'daily')::numeric, 0))
    on conflict (vehicle_id) do update set daily = excluded.daily;
  select * into nv from vehicles where id = vid;
  new_rev := c.rev + 1; msg := nv.name || ' guardado.';
  perform public._log_cmd(p_cmd, 'editar-vehiculo', 'Vehículo', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect) values (p_cmd, 'Vehículo', vid, coalesce(o.status, '—'), nv.status, 'Ficha actualizada');
  -- Si el vehículo dejó de ser apto, sus reservas futuras (de meses abiertos) pasan a En revisión.
  for x in select id, est_id, task_id, start_at, hours from trips where vehicle_id = vid and status = 'Confirmada' and start_at >= p_now
      and not exists (select 1 from closures where month = to_char(trips.start_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM')) loop
    select array_agg(p) into hard from unnest(public.trip_problems(vid, x.est_id, x.task_id, x.start_at, x.hours, '{}', array[x.id])) p
      where p like nv.name || ' está %' or p like nv.name || ' tiene %';
    if hard is not null then
      update trips set status = 'En revisión', prev_vehicle_id = vid, vehicle_id = null, equip_ids = '{}', reason = array_to_string(hard, ' '), rev = rev + 1 where id = x.id;
      insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect, reason)
        values (p_cmd, 'Salida', x.id, 'Confirmada', 'En revisión', 'Perdió ' || nv.name, array_to_string(hard, ' '));
    end if;
  end loop;
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Mantenimiento hecho ─────────
create or replace function public.register_maintenance(p_cmd text, p_hash text, p_maint text, p_km numeric, p_cost numeric, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; m maintenances%rowtype; problem text; msg text; new_rev bigint; payload jsonb;
  lid text := 'l' || substr(md5(random()::text || clock_timestamp()::text), 1, 8); today date := (p_now at time zone 'America/Argentina/Buenos_Aires')::date;
  new_km numeric; new_date date;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para registrar mantenimientos.'); end if;
  payload := jsonb_build_object('maint', p_maint, 'km', p_km, 'cost', p_cost);
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  select * into m from maintenances where id = p_maint for update;
  if role_ <> 'admin' then problem := 'Tu rol no puede registrar mantenimientos.';
  elsif m.id is null or not (coalesce(p_km, 0) > 0) then problem := 'Cargá los kilómetros del mantenimiento.';
  elsif coalesce(p_cost, 0) < 0 then problem := 'El costo no puede ser negativo.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'mantenimiento-hecho', 'Mantenimiento', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_km := case when m.interval_km is not null then p_km + m.interval_km else m.due_km end;
  new_date := case when m.interval_days is not null then today + m.interval_days else m.due_date end;
  update maintenances set due_km = new_km, due_date = new_date where id = m.id;
  insert into maintenance_logs(id, vehicle_id, type, done_at, km, cost) values (lid, m.vehicle_id, m.type, today, p_km, coalesce(p_cost, 0));
  new_rev := c.rev + 1;
  msg := m.type || ' registrado: el contador arranca desde ' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km.';
  perform public._log_cmd(p_cmd, 'mantenimiento-hecho', 'Mantenimiento', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect)
    values (p_cmd, 'Mantenimiento', m.id, 'Vencido o próximo', 'Al día', 'Nuevo vencimiento: ' || coalesce(new_km::text, ''));
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Establecimientos ─────────
create or replace function public.save_establishment(p_cmd text, p_hash text, p_est jsonb, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; problem text; msg text; new_rev bigint; payload jsonb; eid text := p_est->>'id'; existed boolean;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para editar establecimientos.'); end if;
  payload := p_est;
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  if role_ not in ('admin','mostrador') then problem := 'Tu rol no puede editar establecimientos.';
  elsif coalesce(eid, '') = '' or coalesce(trim(p_est->>'name'), '') = '' or not (coalesce((p_est->>'km')::numeric, 0) > 0) then problem := 'Poné nombre y una distancia mayor a 0 km.';
  elsif (p_est->>'road') not in ('asfalto','ripio','tierra') or coalesce(trim(p_est->>'partido'), '') = '' then problem := 'Revisá el partido y el tipo de camino.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'editar-establecimiento', 'Establecimiento', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  existed := exists (select 1 from establishments where id = eid);
  insert into establishments(id, name, partido, km, road, producer)
    values (eid, p_est->>'name', p_est->>'partido', (p_est->>'km')::numeric, p_est->>'road', coalesce(p_est->>'producer', ''))
    on conflict (id) do update set name = excluded.name, partido = excluded.partido, km = excluded.km, road = excluded.road, producer = excluded.producer;
  new_rev := c.rev + 1; msg := (p_est->>'name') || ' guardado.';
  perform public._log_cmd(p_cmd, 'editar-establecimiento', 'Establecimiento', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect)
    values (p_cmd, 'Establecimiento', eid, case when existed then 'Cargado' else '—' end, 'Guardado', case when existed then 'Datos actualizados' else 'Alta de establecimiento' end);
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Estado de un equipo ─────────
create or replace function public.set_equip_status(p_cmd text, p_hash text, p_equip text, p_status text, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; q equipment%rowtype; problem text; msg text; new_rev bigint; payload jsonb;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para cambiar el estado de un equipo.'); end if;
  payload := jsonb_build_object('equip', p_equip, 'status', p_status);
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  select * into q from equipment where id = p_equip for update;
  if role_ <> 'admin' then problem := 'Tu rol no puede cambiar el estado de un equipo.';
  elsif q.id is null then problem := 'El equipo no existe.';
  elsif p_status not in ('Apto','En revisión','Fuera de servicio') then problem := 'Estado inválido.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'estado-equipo', 'Equipo', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_rev := c.rev + 1; msg := 'Estado del equipo actualizado.';
  update equipment set status = p_status, rev = rev + 1 where id = q.id;
  perform public._log_cmd(p_cmd, 'estado-equipo', 'Equipo', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect) values (p_cmd, 'Equipo', q.id, q.status, p_status, q.name || ' ahora está ' || p_status);
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Ajustes del cierre ─────────
create or replace function public.resolve_adjustment(p_cmd text, p_hash text, p_adj text, p_apply boolean, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; a adjustments%rowtype; problem text; msg text; new_rev bigint; payload jsonb;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para resolver ajustes.'); end if;
  payload := jsonb_build_object('adj', p_adj, 'apply', p_apply);
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  select * into a from adjustments where id = p_adj for update;
  if role_ <> 'admin' then problem := 'Tu rol no puede resolver ajustes.';
  elsif a.id is null or a.status <> 'pendiente' then problem := 'El ajuste ya fue resuelto.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'ajuste-cierre', 'Ajuste', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_rev := c.rev + 1;
  msg := case when p_apply then 'Ajuste aplicado como movimiento vinculado al cierre.' else 'Ajuste rechazado.' end;
  update adjustments set status = case when p_apply then 'aplicado' else 'rechazado' end where id = a.id;
  perform public._log_cmd(p_cmd, 'ajuste-cierre', 'Ajuste', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect)
    values (p_cmd, 'Ajuste', a.id, 'pendiente', case when p_apply then 'aplicado' else 'rechazado' end, msg);
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Configuración ─────────
create or replace function public.save_config(p_cmd text, p_hash text, p_config jsonb, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; problem text; msg text; new_rev bigint; payload jsonb;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para cambiar la configuración.'); end if;
  payload := p_config;
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  if role_ <> 'admin' then problem := 'Tu rol no puede cambiar la configuración.';
  elsif coalesce((p_config->>'price_per_km')::numeric, -1) < 0 or coalesce((p_config->>'min_charge')::numeric, -1) < 0 or coalesce((p_config->>'night_surcharge')::numeric, -1) < 0
     or coalesce((p_config->>'fuel_price')::numeric, -1) < 0 or coalesce((p_config->>'rain_hours')::numeric, -1) < 0 or coalesce((p_config->>'warn_pct')::numeric, -1) < 0
     or not (coalesce((p_config->>'speed_asphalt')::numeric, 0) > 0) or not (coalesce((p_config->>'speed_dirt')::numeric, 0) > 0)
     or coalesce((p_config->>'night_from')::int, -1) not between 0 and 24 or coalesce((p_config->>'night_to')::int, -1) not between 0 and 24 then
    problem := 'Revisá los valores: tarifas, horas y porcentajes no pueden ser negativos, y las velocidades tienen que ser mayores a 0.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'configuracion', 'Configuración', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_rev := c.rev + 1; msg := 'Configuración guardada. Las salidas cerradas conservan sus precios.';
  update config set price_per_km = (p_config->>'price_per_km')::numeric, min_charge = (p_config->>'min_charge')::numeric,
    night_surcharge = (p_config->>'night_surcharge')::numeric, fuel_price = (p_config->>'fuel_price')::numeric, rain_hours = (p_config->>'rain_hours')::int,
    warn_pct = (p_config->>'warn_pct')::numeric, speed_asphalt = (p_config->>'speed_asphalt')::numeric, speed_dirt = (p_config->>'speed_dirt')::numeric,
    night_from = (p_config->>'night_from')::int, night_to = (p_config->>'night_to')::int, rev = new_rev where id = 1;
  perform public._log_cmd(p_cmd, 'configuracion', 'Configuración', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect) values (p_cmd, 'Configuración', '1', 'Anterior', 'Nueva', 'Tarifas y reglas actualizadas');
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Resolver una excepción ─────────
create or replace function public.resolve_exception(
  p_cmd text, p_hash text, p_key text, p_trip text, p_action text, p_target text, p_equip text[], p_reason text, p_now timestamptz
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; t trips%rowtype; problem text; msg text; new_rev bigint; payload jsonb;
  probs text[]; change text; to_status text; from_name text; did text := 'd' || substr(md5(random()::text || clock_timestamp()::text), 1, 8);
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para resolver excepciones.'); end if;
  payload := jsonb_build_object('key', p_key, 'trip', p_trip, 'action', p_action, 'target', p_target, 'equip', p_equip, 'reason', p_reason);
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  select * into t from trips where id = p_trip for update;
  if role_ not in ('admin','mostrador') then problem := 'Tu rol no puede aplicar una solución (solo coordinación o administración).';
  elsif coalesce(trim(p_reason), '') = '' then problem := 'Escribí el motivo: toda decisión queda registrada.';
  elsif t.id is null or p_key is distinct from (p_trip || ':' || split_part(p_key, ':', 2)) then problem := 'La salida no existe.';
  elsif t.status not in ('Confirmada','En revisión') then problem := 'La salida ya no admite esta decisión.';
  elsif exists (select 1 from closures where month = to_char(t.start_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM')) then problem := 'Ese mes está cerrado: es de solo lectura.';
  elsif exists (select 1 from decisions where exception_key = p_key) then problem := 'Esa excepción ya fue resuelta.';
  elsif p_action not in ('vehiculo','veterinario','mantener','reprogramar') then problem := 'Acción desconocida.';
  end if;
  if problem is null and p_action = 'vehiculo' then
    if not exists (select 1 from vehicles where id = p_target) then problem := 'El vehículo elegido no existe.';
    else
      perform 1 from vehicles where id = p_target for update;
      perform 1 from equipment where id = any (coalesce(p_equip, '{}')) order by id for update;
      probs := public.trip_problems(p_target, t.est_id, t.task_id, t.start_at, t.hours, p_equip, array[t.id]);
      if cardinality(probs) > 0 then problem := 'La alternativa ya no es viable: ' || array_to_string(probs, ' '); end if;
    end if;
  elsif problem is null and p_action = 'veterinario' then
    if not exists (select 1 from profiles where id::text = p_target and role = 'vet') then problem := 'El veterinario elegido no existe.';
    elsif exists (select 1 from absences where vet_id::text = p_target and from_at <= t.start_at and t.start_at < to_at) then problem := 'El veterinario elegido está ausente en ese horario.';
    end if;
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'resolver-excepcion', 'Excepción', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;

  to_status := t.status;
  if p_action = 'vehiculo' then
    select name into from_name from vehicles where id = coalesce(t.vehicle_id, t.prev_vehicle_id);
    change := coalesce(from_name, '—') || ' → ' || (select name from vehicles where id = p_target);
    update trips set vehicle_id = p_target, equip_ids = coalesce(p_equip, '{}'), status = 'Confirmada', reason = null, rev = rev + 1 where id = t.id;
    to_status := 'Confirmada';
  elsif p_action = 'veterinario' then
    change := (select full_name from profiles where id = t.vet_id) || ' → ' || (select full_name from profiles where id::text = p_target);
    update trips set vet_id = p_target::uuid, rev = rev + 1 where id = t.id;
  elsif p_action = 'mantener' then
    change := 'Se acepta el cambio de demanda y se mantiene la reserva';
    update trips set demand_note = null, rev = rev + 1 where id = t.id;
  else
    change := 'Pasa a Reprogramada';
    update trips set status = 'Reprogramada', prev_vehicle_id = coalesce(t.vehicle_id, t.prev_vehicle_id), vehicle_id = null, equip_ids = '{}', reason = p_reason, rev = rev + 1 where id = t.id;
    to_status := 'Reprogramada';
  end if;
  insert into decisions(id, exception_key, trip_id, actor, reason, change, at) values (did, p_key, t.id, me, p_reason, change, p_now);
  new_rev := c.rev + 1; msg := 'Decisión registrada para ' || t.id || '.';
  perform public._log_cmd(p_cmd, 'resolver-excepcion', 'Excepción', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect, reason) values (p_cmd, 'Salida', t.id, t.status, to_status, change, p_reason);
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Datos de ejemplo (solo administración, solo si no hay salidas) ─────────
create or replace function public.load_demo_data(p_cmd text, p_hash text, p_data jsonb, p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; r jsonb; problem text; msg text; new_rev bigint; pl jsonb;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
  j jsonb := coalesce(p_data, '{}'::jsonb);
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para cargar los datos de ejemplo.'); end if;
  pl := jsonb_build_object('demo', true);
  select * into c from config where id = 1 for update;
  r := public._cmd_replay(p_cmd, p_hash); if r is not null then return r; end if;
  if role_ <> 'admin' then problem := 'Solo Administración puede cargar los datos de ejemplo.';
  elsif exists (select 1 from trips limit 1) then problem := 'Ya hay salidas cargadas: no se pisa nada.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'datos-ejemplo', 'Datos', null, pl, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  insert into maintenance_logs(id, vehicle_id, type, done_at, km, cost) select id, vehicle_id, type, done_at, km, cost from jsonb_populate_recordset(null::maintenance_logs, coalesce(j->'maintenance_logs', '[]'));
  insert into rains(id, partido, at, mm, actor) select id, partido, at, mm, actor from jsonb_populate_recordset(null::rains, coalesce(j->'rains', '[]'));
  insert into absences(id, vet_id, from_at, to_at, reason) select id, vet_id, from_at, to_at, reason from jsonb_populate_recordset(null::absences, coalesce(j->'absences', '[]'));
  insert into trips(id, vet_id, est_id, task_id, start_at, hours, priority, urgent, vehicle_id, equip_ids, status, reason, prev_vehicle_id, real_km, fuel_l, notes, created_by, command_id, fuel_amount, demand_note)
    select id, vet_id, est_id, task_id, start_at, hours, priority, urgent, vehicle_id, equip_ids, status, reason, prev_vehicle_id, real_km, fuel_l, notes, created_by, command_id, fuel_amount, demand_note
    from jsonb_populate_recordset(null::trips, coalesce(j->'trips', '[]'));
  insert into trip_billing(trip_id, km, charge, cost, fuel_cost, fixed_cost, price_per_km, min_charge, night_surcharge, fuel_price)
    select trip_id, km, charge, cost, fuel_cost, fixed_cost, price_per_km, min_charge, night_surcharge, fuel_price from jsonb_populate_recordset(null::trip_billing, coalesce(j->'trip_billing', '[]'));
  insert into proposals(id, name, base_rev, base_date, base_trip_id, changes, reason, created_by, status, decided_by, decision_reason, decided_at)
    select id, name, base_rev, base_date, base_trip_id, changes, reason, created_by, status, decided_by, decision_reason, decided_at from jsonb_populate_recordset(null::proposals, coalesce(j->'proposals', '[]'));
  insert into decisions(id, exception_key, trip_id, actor, reason, change, at) select id, exception_key, trip_id, actor, reason, change, at from jsonb_populate_recordset(null::decisions, coalesce(j->'decisions', '[]'));
  insert into commands(id, type, entity, actor, at, expected_rev, payload, hash, status, rev, message)
    select id, type, entity, actor, at, expected_rev, payload, hash, status, rev, message from jsonb_populate_recordset(null::commands, coalesce(j->'commands', '[]'));
  insert into domain_events(id, command_id, entity, entity_id, from_state, to_state, effect, reason, at)
    select id, command_id, entity, entity_id, from_state, to_state, effect, reason, at from jsonb_populate_recordset(null::domain_events, coalesce(j->'domain_events', '[]'));
  insert into closures(id, month, closed_at, by, command_id) select id, month, closed_at, by, command_id from jsonb_populate_recordset(null::closures, coalesce(j->'closures', '[]'));
  insert into adjustments(id, closure_id, vehicle_id, amount, reason, status, created_by) select id, closure_id, vehicle_id, amount, reason, status, created_by from jsonb_populate_recordset(null::adjustments, coalesce(j->'adjustments', '[]'));
  new_rev := c.rev + 1; msg := 'Datos de ejemplo cargados en la base.';
  perform public._log_cmd(p_cmd, 'datos-ejemplo', 'Datos', null, pl, p_hash, 'aplicado', new_rev, msg);
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;

-- ───────── Corrección de etapa4: texto suelto agregado a una lista ─────────
-- En trip_problems y reserve_trip, `lista || 'texto'` sin tipo explícito falla ("malformed array literal") cuando se ejecuta esa rama;
-- por eso cerrar una salida podía fallar si el vehículo tenía otras reservas futuras. Mismas funciones, con el texto tipado.
create or replace function public.trip_problems(
  p_vehicle text, p_est text, p_task text, p_start timestamptz, p_hours numeric,
  p_equip text[], p_ignore text[]
) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  c config%rowtype; v vehicles%rowtype; e establishments%rowtype; tk task_types%rowtype;
  r text[] := '{}'; km numeric; tr numeric; t_from timestamptz; t_to timestamptz; k_from timestamptz; k_to timestamptz;
  m record; x record; q record; kinds text[]; have text[]; today date;
begin
  select * into c from config where id = 1;
  select * into v from vehicles where id = p_vehicle;
  select * into e from establishments where id = p_est;
  select * into tk from task_types where id = p_task;
  if v.id is null or e.id is null or tk.id is null then return array['Vehículo, establecimiento o tarea inexistente.']; end if;
  km := e.km * 2;
  tr := e.km / case when e.road = 'asfalto' then c.speed_asphalt else c.speed_dirt end;
  t_from := p_start; t_to := p_start + make_interval(secs => (2 * tr + p_hours) * 3600);
  k_from := p_start + make_interval(secs => tr * 3600); k_to := p_start + make_interval(secs => (tr + p_hours) * 3600);
  today := (p_start at time zone 'America/Argentina/Buenos_Aires')::date;

  if v.status <> 'Disponible' then r := r || (v.name || ' está ' || v.status || '.'); end if;
  for m in select * from maintenances where vehicle_id = v.id loop
    if m.due_km is not null and v.km >= m.due_km then
      r := r || (v.name || ' tiene vencido ' || m.type || ' por kilómetros (' || m.due_km || ' km).');
    elsif m.due_km is not null and m.due_km - v.km < km and m.type in ('Service','Cubiertas','Frenos') then
      r := r || (v.name || ' tiene ' || m.type || ' a ' || (m.due_km - v.km) || ' km y esta salida suma ' || km || '.');
    end if;
    if m.due_date is not null and m.due_date <= today then
      r := r || (v.name || ' tiene vencido ' || m.type || ' por fecha.');
    end if;
  end loop;
  if not (e.road = any (v.allowed_roads)) then r := r || (v.name || ' no entra a caminos de ' || e.road || '.');
  elsif e.road = 'tierra' and v.traction = '4x2' and exists (
    select 1 from rains w where w.partido = e.partido and w.at <= p_start and p_start < w.at + make_interval(hours => c.rain_hours)
  ) then r := r || (v.name || ' es 4x2 y hubo lluvia en ' || e.partido || ': camino de tierra intransitable.'); end if;

  for x in
    select t.id, t.start_at, t.hours, es.km as ekm, es.road as eroad from trips t join establishments es on es.id = t.est_id
    where t.vehicle_id = v.id and t.status in ('Confirmada','En curso','Cerrada') and not (t.id = any (coalesce(p_ignore, '{}')))
      and t.start_at < t_to + interval '2 days' and t.start_at > t_from - interval '2 days'
  loop
    if x.start_at < t_to and t_from < x.start_at + make_interval(secs => (2 * x.ekm / case when x.eroad = 'asfalto' then c.speed_asphalt else c.speed_dirt end + x.hours) * 3600) then
      r := r || (v.name || ' ya tiene la salida ' || x.id || ' en ese horario.');
    end if;
  end loop;

  select coalesce(array_agg(k order by k), '{}') into kinds from unnest(tk.equip) k;
  select coalesce(array_agg(kind order by kind), '{}') into have from equipment where id = any (coalesce(p_equip, '{}'));
  if kinds <> have then r := r || 'Los equipos elegidos no son los que pide la tarea.'::text; end if;
  for q in select * from equipment where id = any (coalesce(p_equip, '{}')) loop
    if q.status <> 'Apto' then r := r || (q.name || ' no está apto (' || q.status || ').'); end if;
    if q.kind = 'cepo' and v.traction = '4x2' then r := r || ('El cepo portátil solo viaja en 4x4 y ' || v.name || ' es 4x2.'); end if;
    for x in
      select t.id, t.start_at, t.hours, es.km as ekm, es.road as eroad from trips t join establishments es on es.id = t.est_id
      where t.equip_ids @> array[q.id] and t.status in ('Confirmada','En curso','Cerrada') and not (t.id = any (coalesce(p_ignore, '{}')))
        and t.start_at < t_to + interval '2 days' and t.start_at > t_from - interval '2 days'
    loop
      declare xt numeric := x.ekm / case when x.eroad = 'asfalto' then c.speed_asphalt else c.speed_dirt end;
      begin
        if x.start_at + make_interval(secs => xt * 3600) < k_to and k_from < x.start_at + make_interval(secs => (xt + x.hours) * 3600) then
          r := r || (q.name || ' ya está asignado a la salida ' || x.id || ' en ese horario.');
        end if;
      end;
    end loop;
  end loop;
  return r;
end $$;

create or replace function public.reserve_trip(
  p_cmd text, p_hash text, p_expected_rev bigint, p_vet uuid, p_est text, p_task text,
  p_start timestamptz, p_hours numeric, p_priority int, p_urgent boolean,
  p_vehicle text, p_equip text[], p_displace text[]
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; prev commands%rowtype;
  problems text[]; new_id text; new_rev bigint; d record; n int; msg text; vname text; payload jsonb;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para reservar.'); end if;
  payload := jsonb_build_object('vet', p_vet, 'est', p_est, 'task', p_task, 'start', p_start, 'hours', p_hours, 'vehicle', p_vehicle, 'equip', p_equip, 'displace', p_displace);
  -- Bloqueo: una reserva por vez sobre la agenda.
  select * into c from config where id = 1 for update;
  select * into prev from commands where id = p_cmd and status = 'aplicado';
  if found then
    if prev.hash <> p_hash then
      return jsonb_build_object('ok', false, 'message', 'El id de comando ' || p_cmd || ' ya se usó con otros datos: se rechaza sin cambios.');
    end if;
    return jsonb_build_object('ok', true, 'replay', true, 'message', prev.message || ' (Comando repetido: no se duplicó nada.)',
      'trip_id', (select entity_id from domain_events where command_id = p_cmd order by at limit 1));
  end if;
  if role_ = 'vet' and p_vet <> me then problems := array['Un veterinario solo puede reservar a su nombre.'];
  elsif p_urgent and role_ not in ('admin','mostrador') then problems := array['Tu rol no puede cargar urgencias.'];
  elsif exists (select 1 from closures where month = to_char(p_start at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM')) then
    problems := array['Ese mes está cerrado: es de solo lectura.'];
  elsif p_expected_rev is not null and p_expected_rev <> c.rev then
    problems := array['La agenda cambió (revisión ' || c.rev || ', esperabas ' || p_expected_rev || '). Recargá y volvé a intentar: no se tocó nada.'];
  elsif p_vehicle is not null then
    perform 1 from vehicles where id = p_vehicle for update;
    perform 1 from equipment where id = any (coalesce(p_equip, '{}')) order by id for update;
    problems := public.trip_problems(p_vehicle, p_est, p_task, p_start, p_hours, p_equip, p_displace);
    if p_displace is not null and cardinality(p_displace) > 0 then
      select count(*) into n from trips where id = any (p_displace) and status = 'Confirmada' and priority > p_priority;
      if n <> cardinality(p_displace) then problems := problems || 'Solo se pueden desplazar salidas Confirmadas de menor prioridad.'::text; end if;
    end if;
  end if;
  if problems is not null and cardinality(problems) > 0 then
    msg := 'No sale: ' || array_to_string(problems, ' ');
    insert into commands(id, type, entity, actor, expected_rev, payload, hash, status, rev, message)
      values (rej, case when p_urgent then 'urgencia' else 'reservar-salida' end, 'Salida', me, p_expected_rev, payload, p_hash, 'rechazado', null, msg);
    return jsonb_build_object('ok', false, 'message', msg, 'problems', to_jsonb(problems));
  end if;

  select 'S-' || lpad((coalesce(max(substring(id from '^S-(\d+)$')::int), 0) + 1)::text, 3, '0') into new_id from trips where id ~ '^S-\d+$';
  new_rev := c.rev + 1;
  select name into vname from vehicles where id = p_vehicle;
  msg := case when p_vehicle is null then 'Salida ' || new_id || ' pedida, todavía sin vehículo.'
              when cardinality(coalesce(p_displace, '{}')) > 0 then 'Urgencia ' || new_id || ' en ' || vname || '. Reprogramadas: ' || array_to_string(p_displace, ', ') || '.'
              when p_urgent then 'Urgencia ' || new_id || ' sale en ' || vname || '.'
              else 'Salida ' || new_id || ' confirmada en ' || vname || '.' end;
  insert into commands(id, type, entity, actor, expected_rev, payload, hash, status, rev, message)
    values (p_cmd, case when p_urgent then 'urgencia' else 'reservar-salida' end, 'Salida', me, p_expected_rev, payload, p_hash, 'aplicado', new_rev, msg);
  for d in select id, vehicle_id from trips where id = any (coalesce(p_displace, '{}')) loop
    update trips set status = 'Reprogramada', prev_vehicle_id = d.vehicle_id, vehicle_id = null, equip_ids = '{}', rev = rev + 1,
      reason = 'Desplazada por la urgencia ' || new_id || ' (prioridad 1).' where id = d.id;
    insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect, reason)
      values (p_cmd, 'Salida', d.id, 'Confirmada', 'Reprogramada', 'Liberó ' || vname, 'Urgencia ' || new_id);
  end loop;
  insert into trips(id, vet_id, est_id, task_id, start_at, hours, priority, urgent, vehicle_id, equip_ids, status, created_by, command_id)
    values (new_id, p_vet, p_est, p_task, p_start, p_hours, case when p_urgent then 1 else p_priority end, p_urgent, p_vehicle,
      case when p_vehicle is null then '{}' else coalesce(p_equip, '{}') end,
      case when p_vehicle is null then 'Pedida' else 'Confirmada' end, me, p_cmd);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect)
    values (p_cmd, 'Salida', new_id, case when p_vehicle is null then '—' else 'Pedida' end, case when p_vehicle is null then 'Pedida' else 'Confirmada' end,
      case when p_vehicle is null then 'Salida pedida sin vehículo' else vname || ' y ' || cardinality(coalesce(p_equip, '{}')) || ' equipo(s) reservados' end);
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'trip_id', new_id, 'rev', new_rev);
end $$;

-- ───────── 5) Permisos de todas las funciones privilegiadas + verificación ─────────
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef loop
    execute format('alter function %s set search_path = public', f.sig);
    execute format('revoke all on function %s from public, anon', f.sig);
    if f.proname in ('_log_cmd', '_cmd_replay', 'trip_problems', 'bump_rev', 'guard_closed_month') then
      execute format('revoke all on function %s from authenticated', f.sig);  -- internas: solo las llaman otras funciones
    else
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

do $$
declare f record; bad text := '';
begin
  for f in select p.oid, p.proname, p.proconfig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef loop
    if f.proconfig is null or not exists (select 1 from unnest(f.proconfig) x where x like 'search_path=%') then bad := bad || ' ' || f.proname || '(search_path)'; end if;
    if has_function_privilege('anon', f.oid, 'execute') then bad := bad || ' ' || f.proname || '(anon)'; end if;
    if f.proname in ('_log_cmd', '_cmd_replay', 'trip_problems', 'bump_rev', 'guard_closed_month') = has_function_privilege('authenticated', f.oid, 'execute') then bad := bad || ' ' || f.proname || '(authenticated)'; end if;
  end loop;
  if exists (select 1 from pg_policies where schemaname = 'public' and policyname in ('vet_insert','vet_update','vet_billing_write','mos_insert','mos_update','own_command','own_event','mos_transfers','mos_prop_upd')) then
    bad := bad || ' (quedan políticas viejas)';
  end if;
  if bad <> '' then raise exception 'Verificación de permisos fallida:%', bad; end if;
  raise notice 'etapa6: permisos verificados.';
end $$;
