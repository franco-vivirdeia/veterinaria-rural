-- La Rural · Flota — esquema, permisos (RLS), datos de ejemplo y usuarios de prueba.
-- Pegar completo en Supabase > SQL Editor > Run. Se puede correr más de una vez.

create extension if not exists pgcrypto with schema extensions;

-- ───────── Tablas ─────────
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in ('admin','vet','mostrador'))
);

create table if not exists config (
  id int primary key default 1 check (id = 1),
  price_per_km numeric not null default 1100, min_charge numeric not null default 25000,
  night_surcharge numeric not null default 0.3, fuel_price numeric not null default 1450,
  rain_hours int not null default 48, warn_pct numeric not null default 10,
  speed_asphalt numeric not null default 60, speed_dirt numeric not null default 30,
  night_from int not null default 22, night_to int not null default 6,
  rev bigint not null default 0
);

create table if not exists vehicles (
  id text primary key, name text not null, plate text not null unique, model text not null,
  traction text not null check (traction in ('4x2','4x4')), km numeric not null check (km >= 0),
  l100 numeric not null, fixed_equip text not null default '',
  status text not null default 'Disponible' check (status in ('Disponible','En taller','Fuera de servicio')),
  allowed_roads text[] not null default '{asfalto,ripio,tierra}', workshop_until timestamptz, status_note text,
  rev bigint not null default 0
);
create table if not exists vehicle_costs ( -- costos: solo administración
  vehicle_id text primary key references vehicles(id) on delete cascade, daily numeric not null default 0
);
create table if not exists maintenances (
  id text primary key, vehicle_id text not null references vehicles(id) on delete cascade,
  type text not null check (type in ('Service','Cubiertas','Frenos','VTV','Seguro')),
  interval_km numeric, due_km numeric, interval_days int, due_date date
);
create index if not exists maintenances_vehicle_idx on maintenances(vehicle_id);
create table if not exists maintenance_logs ( -- con costo: solo administración
  id text primary key, vehicle_id text not null references vehicles(id) on delete cascade,
  type text not null, done_at date not null, km numeric not null, cost numeric not null default 0
);
create index if not exists maintenance_logs_vehicle_idx on maintenance_logs(vehicle_id);

create table if not exists equipment (
  id text primary key, name text not null,
  kind text not null check (kind in ('ecografo','termo','cepo','cirugia','partos')),
  status text not null default 'Apto' check (status in ('Apto','En revisión','Fuera de servicio')),
  only_4x4 boolean not null default false, note text, rev bigint not null default 0
);
create table if not exists establishments (
  id text primary key, name text not null, partido text not null, km numeric not null check (km >= 0),
  road text not null check (road in ('asfalto','ripio','tierra')), producer text not null
);
create table if not exists task_types (
  id text primary key, name text not null, hours numeric not null,
  equip text[] not null default '{}', priority int not null check (priority between 1 and 5)
);
create table if not exists rains (
  id text primary key, partido text not null, at timestamptz not null, mm numeric not null,
  actor uuid references profiles(id)
);
create table if not exists absences (
  id text primary key, vet_id uuid not null references profiles(id), from_at timestamptz not null,
  to_at timestamptz not null, reason text not null
);
create index if not exists absences_vet_idx on absences(vet_id, from_at);

create table if not exists trips (
  id text primary key default gen_random_uuid()::text,
  vet_id uuid not null references profiles(id), est_id text not null references establishments(id),
  task_id text not null references task_types(id), start_at timestamptz not null, hours numeric not null,
  priority int not null, urgent boolean not null default false,
  vehicle_id text references vehicles(id), equip_ids text[] not null default '{}',
  status text not null default 'Pedida' check (status in ('Pedida','Confirmada','En curso','Cerrada','Reprogramada','En revisión')),
  reason text, prev_vehicle_id text, real_km numeric, fuel_l numeric, notes text,
  created_by uuid references profiles(id) default auth.uid(), command_id text unique,
  rev bigint not null default 0, created_at timestamptz not null default now()
);
create index if not exists trips_vet_start_idx on trips(vet_id, start_at);
create index if not exists trips_vehicle_start_idx on trips(vehicle_id, start_at);
create index if not exists trips_start_idx on trips(start_at);
create table if not exists trip_billing ( -- facturación y costos congelados: administración (y el veterinario ve el suyo)
  trip_id text primary key references trips(id) on delete cascade,
  km numeric not null, charge numeric not null, cost numeric not null, fuel_cost numeric not null,
  fixed_cost numeric not null, price_per_km numeric not null, min_charge numeric not null,
  night_surcharge numeric not null, fuel_price numeric not null
);
create table if not exists equipment_transfers (
  id text primary key, equip_id text not null references equipment(id),
  from_vehicle_id text references vehicles(id), to_vehicle_id text not null references vehicles(id),
  at timestamptz not null default now(), status text not null check (status in ('Completado','Fallido')),
  reason text, actor uuid references profiles(id) default auth.uid(), command_id text unique
);
create index if not exists transfers_equip_idx on equipment_transfers(equip_id, at);
create table if not exists closures (
  id text primary key, month text not null unique, closed_at timestamptz not null default now(),
  by uuid references profiles(id) default auth.uid(), command_id text unique
);
create table if not exists adjustments (
  id text primary key, closure_id text not null references closures(id), vehicle_id text not null references vehicles(id),
  amount numeric not null, reason text not null,
  status text not null default 'pendiente' check (status in ('pendiente','aplicado','rechazado')),
  created_by uuid references profiles(id) default auth.uid()
);
create index if not exists adjustments_closure_idx on adjustments(closure_id);
create table if not exists commands (
  id text primary key, type text not null, entity text not null, actor uuid references profiles(id) default auth.uid(),
  at timestamptz not null default now(), expected_rev bigint, payload jsonb not null default '{}', hash text,
  status text not null check (status in ('aplicado','rechazado')), rev bigint, message text
);
create index if not exists commands_at_idx on commands(at desc);
create table if not exists domain_events (
  id text primary key default gen_random_uuid()::text, command_id text references commands(id),
  entity text not null, entity_id text not null, from_state text, to_state text, effect text, reason text,
  at timestamptz not null default now()
);
create index if not exists events_at_idx on domain_events(at desc);
create table if not exists proposals (
  id text primary key, name text not null, base_rev bigint not null, base_date timestamptz, base_trip_id text,
  changes jsonb not null default '[]', reason text, created_by uuid references profiles(id) default auth.uid(),
  status text not null default 'pendiente' check (status in ('pendiente','rechazada','aplicada')),
  decided_by uuid references profiles(id), decision_reason text, decided_at timestamptz
);
create table if not exists decisions (
  id text primary key, exception_key text not null, trip_id text references trips(id),
  actor uuid references profiles(id) default auth.uid(), reason text not null, change text, at timestamptz not null default now()
);

-- ───────── Permisos (RLS) ─────────
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as
$$ select role from profiles where id = auth.uid() $$;
revoke all on function public.my_role() from public, anon;
grant execute on function public.my_role() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles','config','vehicles','vehicle_costs','maintenances','maintenance_logs','equipment',
    'establishments','task_types','rains','absences','trips','trip_billing','equipment_transfers','closures',
    'adjustments','commands','domain_events','proposals','decisions'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists admin_all on %I', t);
    execute format('create policy admin_all on %I for all to authenticated using (public.my_role()=''admin'') with check (public.my_role()=''admin'')', t);
  end loop;
  -- Lectura de la flota y del calendario para todo usuario con sesión (sin costos)
  foreach t in array array['profiles','config','vehicles','maintenances','equipment','establishments','task_types',
    'rains','absences','trips','equipment_transfers','closures','domain_events'] loop
    execute format('drop policy if exists staff_read on %I', t);
    execute format('create policy staff_read on %I for select to authenticated using (public.my_role() in (''vet'',''mostrador''))', t);
  end loop;
end $$;

-- Veterinario: crea reservas propias y cierra solo sus salidas; ve su propia facturación
drop policy if exists vet_insert on trips;
create policy vet_insert on trips for insert to authenticated
  with check (public.my_role()='vet' and vet_id = auth.uid());
drop policy if exists vet_update on trips;
create policy vet_update on trips for update to authenticated
  using (public.my_role()='vet' and vet_id = auth.uid()) with check (public.my_role()='vet' and vet_id = auth.uid());
drop policy if exists vet_billing_read on trip_billing;
create policy vet_billing_read on trip_billing for select to authenticated
  using (public.my_role()='vet' and exists (select 1 from trips t where t.id = trip_id and t.vet_id = auth.uid()));
drop policy if exists vet_billing_write on trip_billing;
create policy vet_billing_write on trip_billing for insert to authenticated
  with check (public.my_role()='vet' and exists (select 1 from trips t where t.id = trip_id and t.vet_id = auth.uid()));
-- Mostrador: carga salidas y urgencias en nombre de un veterinario; no ve costos
drop policy if exists mos_insert on trips;
create policy mos_insert on trips for insert to authenticated with check (public.my_role()='mostrador');
drop policy if exists mos_update on trips;
create policy mos_update on trips for update to authenticated
  using (public.my_role()='mostrador' and status <> 'Cerrada') with check (public.my_role()='mostrador');
-- Registro de comandos: cualquier rol inserta el suyo
drop policy if exists own_command on commands;
create policy own_command on commands for insert to authenticated with check (actor = auth.uid());
drop policy if exists own_command_read on commands;
create policy own_command_read on commands for select to authenticated using (actor = auth.uid());
drop policy if exists own_event on domain_events;
create policy own_event on domain_events for insert to authenticated with check (public.my_role() is not null);
drop policy if exists own_profile on profiles;
create policy own_profile on profiles for select to authenticated using (id = auth.uid());

-- ───────── Datos de ejemplo ─────────
insert into config (id) values (1) on conflict do nothing;
insert into vehicles (id,name,plate,model,traction,km,l100,fixed_equip,status,allowed_roads,workshop_until,status_note) values
 ('cam1','Camioneta 1','AB 123 CD','Doble cabina','4x4',142000,11,'Botiquín de campo, manga portátil','Disponible','{asfalto,ripio,tierra}',null,null),
 ('cam2','Camioneta 2','AC 456 EF','Doble cabina','4x4',89900,10.5,'Botiquín de campo, heladera de vacunas','Disponible','{asfalto,ripio,tierra}',null,null),
 ('cam3','Camioneta 3','AA 789 GH','Cabina simple con caja cerrada','4x2',201000,9.5,'Caja cerrada para instrumental','En taller','{asfalto,ripio,tierra}','2026-12-14','frenos'),
 ('uti','Utilitario','AD 321 IJ','Utilitario pequeños animales','4x2',64000,7,'Jaulas de traslado','Disponible','{asfalto,ripio}',null,null)
on conflict do nothing;
insert into vehicle_costs values ('cam1',38000),('cam2',36000),('cam3',28000),('uti',20000) on conflict do nothing;
insert into maintenances (id,vehicle_id,type,interval_km,due_km,interval_days,due_date) values
 ('m1','cam1','Service',10000,150000,365,'2027-05-10'),('m2','cam1','Cubiertas',20000,160000,null,null),
 ('m3','cam1','Frenos',30000,165000,null,null),('m4','cam1','VTV',null,null,365,'2027-03-15'),
 ('m5','cam1','Seguro',null,null,365,'2027-06-30'),
 ('m6','cam2','Service',10000,90000,365,'2027-04-02'),('m7','cam2','Cubiertas',20000,100000,null,null),
 ('m8','cam2','Frenos',30000,110000,null,null),('m9','cam2','VTV',null,null,365,'2027-02-10'),
 ('m10','cam2','Seguro',null,null,365,'2027-08-01'),
 ('m11','cam3','Service',10000,205000,365,'2027-01-20'),('m12','cam3','Frenos',30000,200500,null,null),
 ('m13','cam3','VTV',null,null,365,'2027-05-05'),('m14','cam3','Seguro',null,null,365,'2027-09-12'),
 ('m15','uti','Service',10000,64300,365,'2027-03-01'),('m16','uti','Frenos',30000,90000,null,null),
 ('m17','uti','VTV',null,null,365,'2026-12-20'),('m18','uti','Seguro',null,null,365,'2027-07-18')
on conflict do nothing;
insert into equipment (id,name,kind,status,only_4x4) values
 ('eqA','Ecógrafo A','ecografo','Apto',false),('eqB','Ecógrafo B','ecografo','Apto',false),
 ('eqT','Termo de semen','termo','Apto',false),('eqC','Cepo portátil','cepo','Apto',true),
 ('eqS','Caja de cirugía mayor','cirugia','Apto',false),('eqP','Caja de partos','partos','Apto',false)
on conflict do nothing;
insert into task_types (id,name,hours,equip,priority) values
 ('t1','Urgencia de parto o cesárea',3,'{partos,cirugia}',1),('t2','Cirugía a campo',4,'{cirugia}',2),
 ('t3','Inseminación a tiempo fijo',5,'{termo,ecografo}',2),('t4','Ecografía y diagnóstico de gestación',4,'{ecografo}',3),
 ('t5','Revisación de toros con sangrado y raspaje',4,'{cepo}',3),('t6','Visita de plan sanitario y vacunación',3,'{}',4)
on conflict do nothing;
insert into establishments (id,name,partido,km,road,producer) values
 ('e1','Campo 1','25 de Mayo',8,'asfalto','Productor 1'),('e2','Estancia del Norte','25 de Mayo',22,'asfalto','Productor 2'),
 ('e3','La Esperanza','Bragado',38,'asfalto','Productor 3'),('e4','Campo 4','Chivilcoy',55,'asfalto','Productor 4'),
 ('e5','Estancia San Jorge','Carlos Casares',95,'asfalto','Productor 5'),('e6','Campo 6','25 de Mayo',14,'ripio','Productor 6'),
 ('e7','Los Álamos','Bragado',27,'ripio','Productor 7'),('e8','Campo 8','Chivilcoy',46,'ripio','Productor 8'),
 ('e9','Estancia La Aurora','9 de Julio',70,'ripio','Productor 9'),('e10','Campo 10','Carlos Casares',88,'ripio','Productor 10'),
 ('e11','El Ombú','25 de Mayo',30,'tierra','Productor 11'),('e12','Campo 12','25 de Mayo',60,'tierra','Productor 12'),
 ('e13','Estancia Santa Rosa','Bragado',45,'tierra','Productor 13'),('e14','Campo 14','9 de Julio',75,'tierra','Productor 14'),
 ('e15','La Querencia','Chivilcoy',52,'tierra','Productor 15')
on conflict do nothing;

-- ───────── Usuarios de prueba (un solo rol por usuario) ─────────
do $$
declare r record; uid uuid;
begin
  for r in select * from (values
    ('administracion@larural.test','Rural-Admin-2026!','Administración','admin'),
    ('mostrador@larural.test','Rural-Mostrador-2026!','Mostrador','mostrador'),
    ('martin.ferreyra@larural.test','Rural-Vet1-2026!','Dr. Martín Ferreyra','vet'),
    ('lucia.benitez@larural.test','Rural-Vet2-2026!','Dra. Lucía Benítez','vet'),
    ('tomas.ibarra@larural.test','Rural-Vet3-2026!','Dr. Tomás Ibarra','vet')
  ) as v(email,pass,name,role) loop
    select id into uid from auth.users where email = r.email;
    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,
        raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new)
      values ('00000000-0000-0000-0000-000000000000',uid,'authenticated','authenticated',r.email,
        extensions.crypt(r.pass,extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}',
        jsonb_build_object('full_name',r.name),now(),now(),'','','','');
      insert into auth.identities (id,user_id,provider_id,provider,identity_data,last_sign_in_at,created_at,updated_at)
      values (gen_random_uuid(),uid,uid::text,'email',
        jsonb_build_object('sub',uid::text,'email',r.email,'email_verified',true),now(),now(),now());
    end if;
    insert into profiles (id,full_name,role) values (uid,r.name,r.role)
      on conflict (id) do update set full_name = excluded.full_name, role = excluded.role;
  end loop;
end $$;
-- Permisos de las tablas para usuarios logueados (la seguridad por rol la hacen las políticas RLS).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
