-- La Rural · Flota — etapa 5: cerrar salida, traslados de equipos, aplicar planes y cierre mensual resueltos dentro de la base.
-- Pegar completo en Supabase > SQL Editor > Run. Se puede correr más de una vez. Requiere haber corrido antes etapa4.sql.
-- Cada función es una sola transacción, todo o nada: bloquea la agenda (fila de config), valida el rol, repite sin duplicar
-- (mismo id de comando + mismos datos), rechaza si la revisión esperada quedó vieja y, si todo cumple, guarda los cambios,
-- el comando, los eventos y sube la revisión. Un rechazo queda en el historial sin tocar nada más.

create or replace function public._log_cmd(
  p_id text, p_type text, p_entity text, p_expected bigint, p_payload jsonb, p_hash text, p_status text, p_rev bigint, p_msg text
) returns void language sql security definer set search_path = public as $$
  insert into commands(id, type, entity, actor, expected_rev, payload, hash, status, rev, message)
  values (p_id, p_type, p_entity, auth.uid(), p_expected, p_payload, p_hash, p_status, p_rev, p_msg)
$$;
revoke all on function public._log_cmd(text,text,text,bigint,jsonb,text,text,bigint,text) from public, anon, authenticated;

-- ───────── Cerrar salida ─────────
create or replace function public.close_trip(
  p_cmd text, p_hash text, p_trip text, p_km numeric, p_fuel_l numeric, p_fuel_amount numeric, p_notes text, p_now timestamptz
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; prev commands%rowtype; t trips%rowtype;
  v vehicles%rowtype; e establishments%rowtype; daily_ numeric; hrs numeric; base numeric; hr numeric; night boolean;
  chg numeric; fuel_c numeric; fixed_c numeric; new_rev bigint; msg text; problem text; payload jsonb; x record; hard text[];
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para cerrar la salida.'); end if;
  payload := jsonb_build_object('trip', p_trip, 'km', p_km, 'fuel_l', p_fuel_l, 'fuel_amount', p_fuel_amount, 'notes', p_notes);
  select * into c from config where id = 1 for update;
  select * into prev from commands where id = p_cmd and status = 'aplicado';
  if found then
    if prev.hash <> p_hash then return jsonb_build_object('ok', false, 'message', 'El id de comando ' || p_cmd || ' ya se usó con otros datos: se rechaza sin cambios.'); end if;
    return jsonb_build_object('ok', true, 'replay', true, 'message', prev.message || ' (Comando repetido: no se duplicó nada.)');
  end if;
  select * into t from trips where id = p_trip for update;
  if t.id is null then problem := 'La salida no existe.';
  elsif role_ not in ('admin','vet') or (role_ = 'vet' and t.vet_id <> me) then problem := 'Solo podés cerrar tus propias salidas.';
  elsif exists (select 1 from closures where month = to_char(t.start_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM')) then problem := 'Ese mes está cerrado: es de solo lectura.';
  elsif t.status <> 'En curso' then problem := 'Primero la salida tiene que estar En curso.';
  elsif not (coalesce(p_km, 0) > 0) then problem := 'Cargá los kilómetros reales (más de 0).';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'cerrar-salida', 'Salida', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;

  select * into v from vehicles where id = t.vehicle_id for update;
  select * into e from establishments where id = t.est_id;
  select coalesce(max(daily), 0) into daily_ from vehicle_costs where vehicle_id = v.id;
  hrs := 2 * e.km / case when e.road = 'asfalto' then c.speed_asphalt else c.speed_dirt end + t.hours;
  base := greatest(p_km * c.price_per_km, c.min_charge);
  hr := extract(hour from t.start_at at time zone 'America/Argentina/Buenos_Aires') + extract(minute from t.start_at at time zone 'America/Argentina/Buenos_Aires') / 60;
  night := t.urgent and (hr >= c.night_from or hr < c.night_to);
  chg := round(case when night then base * (1 + c.night_surcharge) else base end);
  fuel_c := round(p_km * v.l100 / 100 * c.fuel_price);
  fixed_c := round(daily_ * hrs / 24);

  new_rev := c.rev + 1;
  update trips set status = 'Cerrada', real_km = p_km, fuel_l = p_fuel_l, fuel_amount = p_fuel_amount, notes = p_notes, rev = rev + 1 where id = t.id;
  insert into trip_billing(trip_id, km, charge, cost, fuel_cost, fixed_cost, price_per_km, min_charge, night_surcharge, fuel_price)
    values (t.id, p_km, chg, fuel_c + fixed_c, fuel_c, fixed_c, c.price_per_km, c.min_charge, c.night_surcharge, c.fuel_price)
    on conflict (trip_id) do update set km = excluded.km, charge = excluded.charge, cost = excluded.cost, fuel_cost = excluded.fuel_cost,
      fixed_cost = excluded.fixed_cost, price_per_km = excluded.price_per_km, min_charge = excluded.min_charge,
      night_surcharge = excluded.night_surcharge, fuel_price = excluded.fuel_price;
  update vehicles set km = km + p_km, rev = rev + 1 where id = v.id;
  msg := 'Salida ' || t.id || ' cerrada: ' || p_km || ' km. ' || v.name || ' ahora tiene ' || (v.km + p_km) || ' km.';
  perform public._log_cmd(p_cmd, 'cerrar-salida', 'Salida', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect)
    values (p_cmd, 'Salida', t.id, 'En curso', 'Cerrada', '+' || p_km || ' km al vehículo; traslado ' || chg);

  -- Si el vehículo dejó de ser apto con los nuevos km, sus reservas futuras pasan a En revisión.
  for x in select id, est_id, task_id, start_at, hours from trips where vehicle_id = v.id and status = 'Confirmada' and start_at >= p_now loop
    select array_agg(p) into hard from unnest(public.trip_problems(v.id, x.est_id, x.task_id, x.start_at, x.hours, '{}', array[x.id])) p
      where p like v.name || ' está %' or p like v.name || ' tiene %';
    if hard is not null then
      update trips set status = 'En revisión', prev_vehicle_id = v.id, vehicle_id = null, equip_ids = '{}', reason = array_to_string(hard, ' '), rev = rev + 1 where id = x.id;
      insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect, reason)
        values (p_cmd, 'Salida', x.id, 'Confirmada', 'En revisión', 'Perdió ' || v.name, array_to_string(hard, ' '));
    end if;
  end loop;
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;
revoke all on function public.close_trip(text,text,text,numeric,numeric,numeric,text,timestamptz) from public, anon;
grant execute on function public.close_trip(text,text,text,numeric,numeric,numeric,text,timestamptz) to authenticated;

-- ───────── Cierre mensual ─────────
create or replace function public.close_month(p_cmd text, p_hash text, p_month text, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; prev commands%rowtype;
  open_ text[]; msg text; new_rev bigint; payload jsonb; problem text;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para cerrar el mes.'); end if;
  payload := jsonb_build_object('month', p_month);
  select * into c from config where id = 1 for update;
  select * into prev from commands where id = p_cmd and status = 'aplicado';
  if found then
    if prev.hash <> p_hash then return jsonb_build_object('ok', false, 'message', 'El id de comando ' || p_cmd || ' ya se usó con otros datos: se rechaza sin cambios.'); end if;
    return jsonb_build_object('ok', true, 'replay', true, 'message', prev.message || ' (Comando repetido: no se duplicó nada.)');
  end if;
  if role_ <> 'admin' then problem := 'Tu rol no puede cerrar el mes.';
  elsif exists (select 1 from closures where month = p_month) then problem := 'Ese mes ya está cerrado.';
  else
    select array_agg(id order by start_at) into open_ from trips
      where to_char(start_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM') = p_month
        and status in ('En curso','Confirmada','Pedida') and start_at < p_now;
    if open_ is not null then problem := 'Quedan ' || cardinality(open_) || ' salidas sin cerrar (' || array_to_string(open_, ', ') || ').'; end if;
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'cierre-mensual', 'Mes', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_rev := c.rev + 1;
  msg := 'Mes ' || p_month || ' cerrado: solo lectura.';
  insert into closures(id, month, closed_at, by, command_id) values ('c' || substr(md5(random()::text || clock_timestamp()::text), 1, 8), p_month, p_now, me, p_cmd);
  perform public._log_cmd(p_cmd, 'cierre-mensual', 'Mes', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect) values (p_cmd, 'Mes', p_month, 'Abierto', 'Cerrado', 'Costos y cobros congelados');
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;
revoke all on function public.close_month(text,text,text,timestamptz) from public, anon;
grant execute on function public.close_month(text,text,text,timestamptz) to authenticated;

-- ───────── Traslado de equipos entre camionetas ─────────
create or replace function public.transfer_equip(p_cmd text, p_hash text, p_equip text, p_to text, p_day timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; prev commands%rowtype; q equipment%rowtype;
  v vehicles%rowtype; from_v text; from_name text; hold trips%rowtype; why text; msg text; new_rev bigint; payload jsonb;
  tid text := 'tr' || substr(md5(random()::text || clock_timestamp()::text), 1, 8);
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para trasladar equipos.'); end if;
  payload := jsonb_build_object('equip', p_equip, 'to', p_to, 'day', p_day);
  select * into c from config where id = 1 for update;
  select * into prev from commands where id = p_cmd and status = 'aplicado';
  if found then
    if prev.hash <> p_hash then return jsonb_build_object('ok', false, 'message', 'El id de comando ' || p_cmd || ' ya se usó con otros datos: se rechaza sin cambios.'); end if;
    return jsonb_build_object('ok', true, 'replay', true, 'message', prev.message || ' (Comando repetido: no se duplicó nada.)');
  end if;
  if role_ not in ('admin','mostrador') then
    msg := 'Tu rol no puede trasladar equipos.';
    perform public._log_cmd(rej, 'trasladar-equipo', 'Equipo', null, payload, p_hash, 'rechazado', null, msg);
    return jsonb_build_object('ok', false, 'message', msg);
  end if;
  select * into q from equipment where id = p_equip for update;
  select * into v from vehicles where id = p_to;
  if q.id is null or v.id is null then return jsonb_build_object('ok', false, 'message', 'Equipo o camioneta inexistente.'); end if;
  select to_vehicle_id into from_v from equipment_transfers where equip_id = q.id and status = 'Completado' order by at desc limit 1;
  select name into from_name from vehicles where id = from_v;
  if q.status <> 'Apto' then why := q.name || ' está ' || q.status || '.';
  elsif q.only_4x4 and v.traction = '4x2' then why := 'el cepo portátil solo viaja en 4x4.';
  else
    select * into hold from trips where equip_ids @> array[q.id] and status in ('Confirmada','En curso','Cerrada') and vehicle_id <> p_to
      and start_at >= p_day and start_at < p_day + interval '1 day' limit 1;
    if hold.id is not null then
      why := q.name || ' está asignado a la salida ' || hold.id || ' en ' || (select name from vehicles where id = hold.vehicle_id) || ' ese día.';
    end if;
  end if;
  if why is not null then
    msg := 'Traslado fallido: ' || why || ' ' || q.name || ' se queda en ' || coalesce(from_name, 'el local') || '.';
    insert into equipment_transfers(id, equip_id, from_vehicle_id, to_vehicle_id, at, status, reason, actor, command_id)
      values (tid, q.id, from_v, p_to, p_day, 'Fallido', why, me, null);
    perform public._log_cmd(rej, 'trasladar-equipo', 'Equipo', null, payload, p_hash, 'rechazado', null, msg);
    return jsonb_build_object('ok', false, 'message', msg);
  end if;
  new_rev := c.rev + 1;
  msg := q.name || ' viaja en ' || v.name || '. Un solo lugar a la vez: no se duplicó inventario.';
  insert into equipment_transfers(id, equip_id, from_vehicle_id, to_vehicle_id, at, status, actor, command_id)
    values (tid, q.id, from_v, p_to, p_day, 'Completado', me, p_cmd);
  perform public._log_cmd(p_cmd, 'trasladar-equipo', 'Equipo', null, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect)
    values (p_cmd, 'Equipo', q.id, coalesce(from_name, 'Local'), v.name, 'Traslado entre camionetas');
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;
revoke all on function public.transfer_equip(text,text,text,text,timestamptz) from public, anon;
grant execute on function public.transfer_equip(text,text,text,text,timestamptz) to authenticated;

-- ───────── Aplicar un plan ─────────
create or replace function public.apply_plan(p_cmd text, p_hash text, p_expected_rev bigint, p_proposal text, p_reason text, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; prev commands%rowtype; p proposals%rowtype;
  ch jsonb; t trips%rowtype; problems text[] := '{}'; texts text[]; ab absences%rowtype; msg text; new_rev bigint; payload jsonb; problem text;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para aplicar planes.'); end if;
  payload := jsonb_build_object('proposal', p_proposal, 'reason', p_reason);
  select * into c from config where id = 1 for update;
  select * into prev from commands where id = p_cmd and status = 'aplicado';
  if found then
    if prev.hash <> p_hash then return jsonb_build_object('ok', false, 'message', 'El id de comando ' || p_cmd || ' ya se usó con otros datos: se rechaza sin cambios.'); end if;
    return jsonb_build_object('ok', true, 'replay', true, 'message', prev.message || ' (Comando repetido: no se duplicó nada.)');
  end if;
  select * into p from proposals where id = p_proposal for update;
  if role_ not in ('admin','mostrador') then problem := 'Tu rol no puede aplicar planes.';
  elsif p_expected_rev is not null and p_expected_rev <> c.rev then
    problem := 'La agenda cambió (revisión ' || c.rev || ', esperabas ' || p_expected_rev || '). Recargá y volvé a intentar: no se tocó nada.';
  elsif p.id is null or p.status <> 'pendiente' then problem := 'La propuesta ya fue resuelta.';
  elsif coalesce(trim(p_reason), '') = '' then problem := 'Escribí el motivo de la decisión.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'aplicar-plan', 'Propuesta', p_expected_rev, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;

  -- Se aplican todos los cambios y se valida el resultado completo; si algo choca se deshace todo.
  begin
    for ch in select * from jsonb_array_elements(p.changes) loop
      update trips set
        start_at = case when ch ? 'newStart' and jsonb_typeof(ch->'newStart') = 'number' then to_timestamp((ch->>'newStart')::numeric / 1000.0) else start_at end,
        vehicle_id = case when ch ? 'newVehicleId' then ch->>'newVehicleId' else vehicle_id end
        where id = ch->>'tripId';
    end loop;
    for ch in select * from jsonb_array_elements(p.changes) loop
      select * into t from trips where id = ch->>'tripId';
      if t.id is null then problems := problems || ((ch->>'tripId') || ': la salida no existe.'); continue; end if;
      if t.vehicle_id is null then
        problems := problems || (t.id || ': La salida queda sin vehículo.');
      else
        select coalesce(array_agg(t.id || ': ' || x), '{}') into texts from unnest(public.trip_problems(t.vehicle_id, t.est_id, t.task_id, t.start_at, t.hours, t.equip_ids, array[t.id])) x;
        problems := problems || texts;
      end if;
      select * into ab from absences where vet_id = t.vet_id and from_at <= t.start_at and t.start_at < to_at limit 1;
      if ab.id is not null then problems := problems || (t.id || ': ' || (select full_name from profiles where id = t.vet_id) || ' está ausente (' || ab.reason || ').'); end if;
    end loop;
    if cardinality(problems) > 0 then raise exception 'PLAN_CONFLICT'; end if;
  exception when others then
    if sqlerrm <> 'PLAN_CONFLICT' then raise; end if;
  end;
  if cardinality(problems) > 0 then
    msg := 'No se aplica: la validación final encontró conflictos. La agenda sigue igual.';
    perform public._log_cmd(rej, 'aplicar-plan', 'Propuesta', p_expected_rev, payload, p_hash, 'rechazado', null, msg);
    return jsonb_build_object('ok', false, 'message', msg, 'problems', to_jsonb(problems));
  end if;

  new_rev := c.rev + 1;
  msg := 'Plan ' || p.id || ' aplicado.';
  update trips set rev = rev + 1 where id in (select x->>'tripId' from jsonb_array_elements(p.changes) x);
  update proposals set status = 'aplicada', decided_by = me, decision_reason = p_reason, decided_at = p_now where id = p.id;
  perform public._log_cmd(p_cmd, 'aplicar-plan', 'Propuesta', p_expected_rev, payload, p_hash, 'aplicado', new_rev, msg);
  insert into domain_events(command_id, entity, entity_id, from_state, to_state, effect, reason)
    select p_cmd, 'Salida', x->>'tripId', 'Plan activo', 'Plan ' || p.id, 'Cambio de ' || case when x ? 'newStart' then 'horario' else 'vehículo' end, p_reason
    from jsonb_array_elements(p.changes) x;
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;
revoke all on function public.apply_plan(text,text,bigint,text,text,timestamptz) from public, anon;
grant execute on function public.apply_plan(text,text,bigint,text,text,timestamptz) to authenticated;

-- ───────── Rechazar un plan ─────────
create or replace function public.reject_plan(p_cmd text, p_hash text, p_proposal text, p_reason text, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  role_ text := public.my_role(); me uuid := auth.uid(); c config%rowtype; prev commands%rowtype; p proposals%rowtype;
  msg text; new_rev bigint; payload jsonb; problem text;
  rej text := p_cmd || '!' || to_char(clock_timestamp(), 'HH24MISSMS');
begin
  if me is null or role_ is null then return jsonb_build_object('ok', false, 'message', 'Ingresá con tu usuario para rechazar planes.'); end if;
  payload := jsonb_build_object('proposal', p_proposal, 'reason', p_reason);
  select * into c from config where id = 1 for update;
  select * into prev from commands where id = p_cmd and status = 'aplicado';
  if found then
    if prev.hash <> p_hash then return jsonb_build_object('ok', false, 'message', 'El id de comando ' || p_cmd || ' ya se usó con otros datos: se rechaza sin cambios.'); end if;
    return jsonb_build_object('ok', true, 'replay', true, 'message', prev.message || ' (Comando repetido: no se duplicó nada.)');
  end if;
  select * into p from proposals where id = p_proposal for update;
  if role_ not in ('admin','mostrador') then problem := 'Tu rol no puede rechazar planes.';
  elsif coalesce(trim(p_reason), '') = '' then problem := 'Escribí el motivo del rechazo.';
  elsif p.id is null or p.status <> 'pendiente' then problem := 'La propuesta ya fue resuelta.';
  end if;
  if problem is not null then
    perform public._log_cmd(rej, 'rechazar-plan', 'Propuesta', null, payload, p_hash, 'rechazado', null, problem);
    return jsonb_build_object('ok', false, 'message', problem);
  end if;
  new_rev := c.rev + 1;
  msg := 'Propuesta rechazada.';
  update proposals set status = 'rechazada', decided_by = me, decision_reason = p_reason, decided_at = p_now where id = p.id;
  perform public._log_cmd(p_cmd, 'rechazar-plan', 'Propuesta', null, payload, p_hash, 'aplicado', new_rev, msg);
  update config set rev = new_rev where id = 1;
  return jsonb_build_object('ok', true, 'message', msg, 'rev', new_rev);
end $$;
revoke all on function public.reject_plan(text,text,text,text,timestamptz) from public, anon;
grant execute on function public.reject_plan(text,text,text,text,timestamptz) to authenticated;
