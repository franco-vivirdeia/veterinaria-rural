-- La Rural · Flota — etapa 4: reservas y urgencias resueltas dentro de la base, en una sola operación.
-- Pegar completo en Supabase > SQL Editor > Run. Se puede correr más de una vez.
-- Qué hace reserve_trip (una sola transacción, todo o nada):
--   1) toma la fila de config con bloqueo: dos sesiones no pueden reservar al mismo tiempo el último recurso;
--   2) mismo id de comando + mismos datos = devuelve el resultado guardado; mismo id con otros datos = rechazo sin escrituras;
--   3) revisión esperada vieja = rechazo sin tocar nada;
--   4) valida estado, mantenimientos, service, camino/lluvia, solapes del vehículo y equipos libres/aptos;
--   5) si todo cumple: desplaza (urgencias), crea la salida, guarda el comando y los eventos y sube la revisión.
-- Cualquier error a mitad de camino deshace todo (incluidos historial y reserva).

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
revoke all on function public.trip_problems(text,text,text,timestamptz,numeric,text[],text[]) from public, anon;
grant execute on function public.trip_problems(text,text,text,timestamptz,numeric,text[],text[]) to authenticated;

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
revoke all on function public.reserve_trip(text,text,bigint,uuid,text,text,timestamptz,numeric,int,boolean,text,text[],text[]) from public, anon;
grant execute on function public.reserve_trip(text,text,bigint,uuid,text,text,timestamptz,numeric,int,boolean,text,text[],text[]) to authenticated;
