-- La Rural · Flota — etapa 3. Pegar completo en Supabase > SQL Editor > Run. Se puede correr más de una vez.

-- 1) Dos campos de la salida que la app guarda y el esquema no tenía.
alter table trips add column if not exists fuel_amount numeric;
alter table trips add column if not exists demand_note text;

-- 2) Contador de revisión de la agenda: cualquier rol con sesión lo sube de a uno.
create or replace function public.bump_rev() returns bigint
language sql security definer set search_path = public as
$$ update config set rev = rev + 1 where id = 1 and public.my_role() is not null returning rev $$;
revoke all on function public.bump_rev() from public, anon;
grant execute on function public.bump_rev() to authenticated;

-- 3) Mostrador: carga lluvias, traslados de equipos, establecimientos, planes y decisiones (no ve costos).
do $$
declare t text;
begin
  foreach t in array array['proposals','decisions'] loop
    execute format('drop policy if exists staff_read on %I', t);
    execute format('create policy staff_read on %I for select to authenticated using (public.my_role() in (''vet'',''mostrador''))', t);
  end loop;
end $$;
drop policy if exists mos_rains on rains;
create policy mos_rains on rains for insert to authenticated with check (public.my_role()='mostrador');
drop policy if exists mos_transfers on equipment_transfers;
create policy mos_transfers on equipment_transfers for insert to authenticated with check (public.my_role()='mostrador');
drop policy if exists mos_est_ins on establishments;
create policy mos_est_ins on establishments for insert to authenticated with check (public.my_role()='mostrador');
drop policy if exists mos_est_upd on establishments;
create policy mos_est_upd on establishments for update to authenticated using (public.my_role()='mostrador') with check (public.my_role()='mostrador');
drop policy if exists mos_prop_upd on proposals;
create policy mos_prop_upd on proposals for update to authenticated using (public.my_role()='mostrador') with check (public.my_role()='mostrador');
drop policy if exists mos_dec_ins on decisions;
create policy mos_dec_ins on decisions for insert to authenticated with check (public.my_role()='mostrador');
