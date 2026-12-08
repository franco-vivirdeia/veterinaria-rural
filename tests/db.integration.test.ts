// Pruebas contra la base real (Supabase), con la clave pública y cuentas de prueba. Nunca usan la clave de servicio.
// Si faltan las variables de entorno, se saltean (y se dice por qué): no cuentan como aprobadas.
// Dejan algunas salidas de prueba en un mes lejano (la app no permite borrar).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { hashOf } from '@/lib/fleet/engine';

const env = process.env;
const need = ['TEST_SUPABASE_URL', 'TEST_SUPABASE_PUBLISHABLE_KEY', 'TEST_VET1_EMAIL', 'TEST_VET1_PASSWORD', 'TEST_VET2_EMAIL', 'TEST_VET2_PASSWORD'];
const missing = need.filter((k) => !env[k]);
if (missing.length) console.warn(`[db.integration] NO SE CORRIERON: faltan ${missing.join(', ')}.`);

async function login(email: string, password: string) {
  const c: SupabaseClient = createClient(env.TEST_SUPABASE_URL!, env.TEST_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return { c, uid: data.user.id };
}

const run = Date.now().toString(36);
// Un día al azar de 2028 a las 07:00 (hora Argentina): evita choques entre corridas.
const day = (n: number) => `2028-${String(1 + (Math.floor(Math.random() * 1e6) % 11)).padStart(2, '0')}-${String(1 + n).padStart(2, '0')}T07:00:00-03:00`;

async function reserve(c: SupabaseClient, vet: string, start: string, o: { id?: string; rev?: number | null; vehicle?: string } = {}) {
  const payload = { vet, start, vehicle: o.vehicle ?? 'cam1', t: o.id };
  const { data, error } = await c.rpc('reserve_trip', {
    p_cmd: o.id ?? `it-${run}-${Math.random().toString(36).slice(2)}`, p_hash: hashOf(payload), p_expected_rev: o.rev ?? null, p_vet: vet,
    p_est: 'e1', p_task: 't6', p_start: start, p_hours: 3, p_priority: 4, p_urgent: false, p_vehicle: o.vehicle ?? 'cam1', p_equip: [], p_displace: [],
  });
  if (error) throw new Error(error.message);
  return data as { ok: boolean; message: string; trip_id?: string; replay?: boolean };
}
const count = async (c: SupabaseClient, table: string) => (await c.from(table).select('*', { count: 'exact', head: true })).count;
const rev = async (c: SupabaseClient) => Number((await c.from('config').select('rev').eq('id', 1).single()).data!.rev);

describe.skipIf(missing.length > 0)('base de datos (Supabase)', () => {
  it('dos sesiones a la vez por el último recurso: aplica una sola, la otra queda sin efectos', async () => {
    const [a, b] = await Promise.all([login(env.TEST_VET1_EMAIL!, env.TEST_VET1_PASSWORD!), login(env.TEST_VET2_EMAIL!, env.TEST_VET2_PASSWORD!)]);
    const start = day(1);
    const before = await count(a.c, 'trips');
    const [r1, r2] = await Promise.all([reserve(a.c, a.uid, start), reserve(b.c, b.uid, start)]);
    expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1);
    const loser = r1.ok ? r2 : r1;
    expect(loser.message).toMatch(/ya tiene una salida/i);
    expect(await count(a.c, 'trips')).toBe(before! + 1);
  });

  it('mismo id de comando repetido: mismo resultado, sin duplicar', async () => {
    const { c, uid } = await login(env.TEST_VET1_EMAIL!, env.TEST_VET1_PASSWORD!);
    const id = `it-${run}-replay`; const start = day(3);
    const first = await reserve(c, uid, start, { id });
    expect(first.ok).toBe(true);
    const n = await count(c, 'trips');
    const again = await reserve(c, uid, start, { id });
    expect(again.ok).toBe(true);
    expect(again.replay).toBe(true);
    expect(again.trip_id).toBe(first.trip_id);
    expect(await count(c, 'trips')).toBe(n);
  });

  it('mismo id con otros datos: se rechaza', async () => {
    const { c, uid } = await login(env.TEST_VET1_EMAIL!, env.TEST_VET1_PASSWORD!);
    const id = `it-${run}-otherdata`;
    expect((await reserve(c, uid, day(5), { id })).ok).toBe(true);
    const n = await count(c, 'trips');
    const bad = await reserve(c, uid, day(6), { id });
    expect(bad.ok).toBe(false);
    expect(bad.message).toMatch(/ya se usó con otros datos/);
    expect(await count(c, 'trips')).toBe(n);
  });

  it('revisión vieja: se rechaza y el estado queda igual', async () => {
    const { c, uid } = await login(env.TEST_VET1_EMAIL!, env.TEST_VET1_PASSWORD!);
    const r0 = await rev(c); const n = await count(c, 'trips');
    const out = await reserve(c, uid, day(8), { rev: r0 - 1 });
    expect(out.ok).toBe(false);
    expect(out.message).toMatch(/La agenda cambió/);
    expect(await rev(c)).toBe(r0);
    expect(await count(c, 'trips')).toBe(n);
  });

  it('RLS con dos veterinarios', async () => {
    const [a, b] = await Promise.all([login(env.TEST_VET1_EMAIL!, env.TEST_VET1_PASSWORD!), login(env.TEST_VET2_EMAIL!, env.TEST_VET2_PASSWORD!)]);
    const mine = await reserve(a.c, a.uid, day(10));
    expect(mine.ok).toBe(true);
    const tripId = mine.trip_id!;
    const close = (cl: SupabaseClient, trip: string, km = 20) => cl.rpc('close_trip', {
      p_cmd: `it-${run}-close-${Math.random().toString(36).slice(2)}`, p_hash: 'h', p_trip: trip, p_km: km, p_fuel_l: 1, p_fuel_amount: 1, p_notes: 'x', p_now: new Date().toISOString(),
    });
    // La otra veterinaria no puede cerrar una salida ajena (aunque cambie el id).
    const other = await close(b.c, tripId);
    expect(other.data?.ok).toBe(false);
    // Ni insertar ni modificar salidas o facturación directamente.
    const ins = await b.c.from('trips').insert({ id: `X-${run}`, vet_id: b.uid, est_id: 'e1', task_id: 't6', start_at: day(12), hours: 3, priority: 4, status: 'Confirmada' });
    expect(ins.error).not.toBeNull();
    const upd = await b.c.from('trips').update({ notes: 'hack' }).eq('id', tripId).select();
    expect(upd.error !== null || (upd.data ?? []).length === 0).toBe(true);
    const insB = await a.c.from('trip_billing').insert({ trip_id: tripId, km: 1, charge: 1, cost: 1, fuel_cost: 0, fixed_cost: 0, price_per_km: 1, min_charge: 1, night_surcharge: 0, fuel_price: 1 });
    expect(insB.error).not.toBeNull();
    const updB = await a.c.from('trip_billing').update({ charge: 1 }).neq('trip_id', '').select();
    expect(updB.error !== null || (updB.data ?? []).length === 0).toBe(true);
    // La dueña sí puede arrancar y cerrar la suya.
    const start = await a.c.rpc('start_trip', { p_cmd: `it-${run}-start`, p_hash: 'h', p_trip: tripId, p_now: new Date().toISOString() });
    expect(start.data?.ok).toBe(true);
    expect((await close(a.c, tripId)).data?.ok).toBe(true);
    // Cada una ve la facturación solo de sus propias salidas.
    const seen = await b.c.from('trip_billing').select('trip_id');
    expect((seen.data ?? []).some((r) => r.trip_id === tripId)).toBe(false);
  });
});
