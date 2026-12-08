// Pruebas contra la base real (Supabase), con la clave pública y cuentas de prueba. Nunca usan la clave de servicio.
// Si faltan las variables de entorno, se saltean con un aviso: una prueba salteada NO cuenta como aprobada.
// Usan dos vehículos de prueba propios (zz-prueba-1 y zz-prueba-2) y días de 2040 en adelante: cada corrida arranca el día siguiente
// a la última salida de prueba, así repetir las pruebas no choca con corridas anteriores. No tocan el kilometraje de los vehículos reales.
// Dejan salidas de prueba en 2040+ (la app no permite borrar) y, al terminar, ponen los vehículos de prueba Fuera de servicio.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashOf } from '@/lib/fleet/engine';

const env = process.env;
const need = ['TEST_SUPABASE_URL', 'TEST_SUPABASE_PUBLISHABLE_KEY', 'TEST_VET1_EMAIL', 'TEST_VET1_PASSWORD', 'TEST_VET2_EMAIL', 'TEST_VET2_PASSWORD', 'TEST_ADMIN_EMAIL', 'TEST_ADMIN_PASSWORD'];
const missing = need.filter((k) => !env[k]);
if (missing.length) console.warn(`[db.integration] NO SE CORRIERON (quedan salteadas, no aprobadas): faltan ${missing.join(', ')}.`);

async function login(email: string, password: string) {
  const c: SupabaseClient = createClient(env.TEST_SUPABASE_URL!, env.TEST_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return { c, uid: data.user.id };
}
const vet1 = () => login(env.TEST_VET1_EMAIL!, env.TEST_VET1_PASSWORD!);
const vet2 = () => login(env.TEST_VET2_EMAIL!, env.TEST_VET2_PASSWORD!);
const admin = () => login(env.TEST_ADMIN_EMAIL!, env.TEST_ADMIN_PASSWORD!);

const V1 = 'zz-prueba-1';
const V2 = 'zz-prueba-2';
const run = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; // ids de comando únicos por corrida
const DAY = 86_400_000;
let base = Date.UTC(2040, 0, 1);
/** Día n de esta corrida (07:00 hora Argentina), contado desde el día siguiente a la última salida de prueba. */
const day = (n: number) => new Date(base + n * DAY + 10 * 3_600_000).toISOString(); // 10:00 UTC = 07:00 en Argentina
/** Medianoche argentina del día n (para los traslados, que miran el día entero). */
const midnight = (n: number) => new Date(base + n * DAY + 3 * 3_600_000).toISOString();
const km = async (c: SupabaseClient, id: string) => Number((await c.from('vehicles').select('km').eq('id', id).single()).data!.km);
const realKm = async (c: SupabaseClient) => JSON.stringify((await c.from('vehicles').select('id,km').not('id', 'like', 'zz-prueba-%').order('id')).data);

async function saveTestVehicle(c: SupabaseClient, id: string, plate: string, status: string, kmNow: number) {
  const vehicle = { id, name: `Prueba ${id.slice(-1)}`, plate, model: 'Vehículo de prueba', traction: '4x4', km: kmNow, l100: 10, daily: 0, fixed_equip: '', status, allowed_roads: ['asfalto', 'ripio', 'tierra'], workshop_until: null, status_note: null };
  const { data, error } = await c.rpc('save_vehicle', { p_cmd: `it-${run}-veh-${id}-${status}`, p_hash: hashOf(vehicle), p_vehicle: vehicle, p_now: new Date().toISOString() });
  if (error || !data?.ok) throw new Error(`save_vehicle ${id}: ${error?.message ?? data?.message}`);
}

async function reserve(c: SupabaseClient, vet: string, start: string, o: { id?: string; rev?: number | null; vehicle?: string; task?: string; equip?: string[]; priority?: number | null } = {}) {
  const vehicle = o.vehicle ?? V1;
  const payload = { vet, start, vehicle, t: o.id, task: o.task, equip: o.equip };
  const { data, error } = await c.rpc('reserve_trip', {
    p_cmd: o.id ?? `it-${run}-${Math.random().toString(36).slice(2)}`, p_hash: hashOf(payload), p_expected_rev: o.rev ?? null, p_vet: vet,
    p_est: 'e1', p_task: o.task ?? 't6', p_start: start, p_hours: 3, p_priority: o.priority === undefined ? 4 : o.priority, p_urgent: false, p_vehicle: vehicle, p_equip: o.equip ?? [], p_displace: [],
  });
  if (error) throw new Error(error.message);
  return data as { ok: boolean; message: string; trip_id?: string; replay?: boolean };
}
const count = async (c: SupabaseClient, table: string, col?: string, val?: string) => {
  const q = c.from(table).select('*', { count: 'exact', head: true });
  return (col ? await q.eq(col, val!) : await q).count;
};
const rev = async (c: SupabaseClient) => Number((await c.from('config').select('rev').eq('id', 1).single()).data!.rev);

describe.skipIf(missing.length > 0)('base de datos (Supabase)', () => {
  let realBefore = '';

  beforeAll(async () => {
    const a = await admin();
    realBefore = await realKm(a.c);
    // Primer día libre: el día siguiente a la última salida de prueba (2040 en adelante).
    const last = await a.c.from('trips').select('start_at').gte('start_at', '2040-01-01T00:00:00Z').order('start_at', { ascending: false }).limit(1);
    if (last.data?.[0]) base = Math.floor(Date.parse(last.data[0].start_at) / DAY) * DAY + 2 * DAY;
    await saveTestVehicle(a.c, V1, 'ZZ 001 PR', 'Disponible', await km(a.c, V1).catch(() => 1000));
    await saveTestVehicle(a.c, V2, 'ZZ 002 PR', 'Disponible', await km(a.c, V2).catch(() => 1000));
  });

  afterAll(async () => {
    const a = await admin();
    await saveTestVehicle(a.c, V1, 'ZZ 001 PR', 'Fuera de servicio', await km(a.c, V1));
    await saveTestVehicle(a.c, V2, 'ZZ 002 PR', 'Fuera de servicio', await km(a.c, V2));
  });

  it('dos sesiones a la vez por el último recurso: aplica una sola, la otra queda sin efectos', async () => {
    const [a, b] = await Promise.all([vet1(), vet2()]);
    const start = day(1);
    const before = await count(a.c, 'trips', 'vehicle_id', V1);
    const [r1, r2] = await Promise.all([reserve(a.c, a.uid, start), reserve(b.c, b.uid, start)]);
    expect([r1.ok, r2.ok].filter(Boolean)).toHaveLength(1);
    const loser = r1.ok ? r2 : r1;
    expect(loser.message).toMatch(/ya tiene (una|la) salida/i);
    expect(await count(a.c, 'trips', 'vehicle_id', V1)).toBe(before! + 1);
  });

  it('mismo id de comando repetido: mismo resultado, sin duplicar', async () => {
    const { c, uid } = await vet1();
    const id = `it-${run}-replay`; const start = day(3);
    const first = await reserve(c, uid, start, { id });
    expect(first.ok).toBe(true);
    const n = await count(c, 'trips', 'vehicle_id', V1);
    const again = await reserve(c, uid, start, { id });
    expect(again.ok).toBe(true);
    expect(again.replay).toBe(true);
    expect(again.trip_id).toBe(first.trip_id);
    expect(await count(c, 'trips', 'vehicle_id', V1)).toBe(n);
  });

  it('mismo id con otros datos: se rechaza', async () => {
    const { c, uid } = await vet1();
    const id = `it-${run}-otherdata`;
    expect((await reserve(c, uid, day(5), { id })).ok).toBe(true);
    const n = await count(c, 'trips', 'vehicle_id', V1);
    const bad = await reserve(c, uid, day(6), { id });
    expect(bad.ok).toBe(false);
    expect(bad.message).toMatch(/ya se usó con otros datos/);
    expect(await count(c, 'trips', 'vehicle_id', V1)).toBe(n);
  });

  it('revisión vieja: se rechaza y el estado queda igual', async () => {
    const { c, uid } = await vet1();
    const r0 = await rev(c); const n = await count(c, 'trips', 'vehicle_id', V1);
    const out = await reserve(c, uid, day(8), { rev: r0 - 1 });
    expect(out.ok).toBe(false);
    expect(out.message).toMatch(/La agenda cambió/);
    expect(await rev(c)).toBe(r0);
    expect(await count(c, 'trips', 'vehicle_id', V1)).toBe(n);
  });

  it('rollback: un error después de la primera escritura no deja reserva, comando, evento ni cambio de revisión', async () => {
    const { c, uid } = await vet1();
    const id = `it-${run}-rollback`;
    const r0 = await rev(c);
    const trips0 = await count(c, 'trips', 'vehicle_id', V1);
    const events0 = await count(c, 'domain_events');
    // Prioridad nula: reserve_trip ya escribió el comando cuando falla la inserción de la salida (restricción NOT NULL).
    await expect(reserve(c, uid, day(9), { id, priority: null })).rejects.toThrow(/priority|null value/i);
    expect(await count(c, 'commands', 'id', id)).toBe(0);
    expect(await count(c, 'domain_events', 'command_id', id)).toBe(0);
    expect(await count(c, 'trips', 'vehicle_id', V1)).toBe(trips0);
    expect(await count(c, 'domain_events')).toBe(events0);
    expect(await rev(c)).toBe(r0);
  });

  it('traslado de equipos: un equipo asignado a una salida no se carga en otra camioneta ese día y el traslado fallido conserva su ubicación', async () => {
    const [v, a] = await Promise.all([vet1(), admin()]);
    const where = async () => (await a.c.from('equipment_transfers').select('to_vehicle_id').eq('equip_id', 'eqA').eq('status', 'Completado').order('at', { ascending: false }).limit(1)).data?.[0]?.to_vehicle_id ?? null;
    const held = await reserve(v.c, v.uid, day(10), { task: 't4', equip: ['eqA'] });
    expect(held.ok).toBe(true);
    const before = await where();
    const failed0 = await count(a.c, 'equipment_transfers', 'status', 'Fallido');
    const id = `it-${run}-transfer`;
    const { data, error } = await a.c.rpc('transfer_equip', { p_cmd: id, p_hash: hashOf({ id }), p_equip: 'eqA', p_to: V2, p_day: midnight(10) });
    expect(error).toBeNull();
    expect(data.ok).toBe(false);
    expect(data.message).toMatch(/asignado a la salida/);
    expect(await where()).toBe(before);
    expect(await count(a.c, 'equipment_transfers', 'status', 'Fallido')).toBe(failed0! + 1);
    expect(await count(a.c, 'equipment_transfers', 'command_id', id)).toBe(0);
  });

  it('RLS: ni un veterinario ni administración escriben directo en closures, adjustments, trips ni trip_billing', async () => {
    const sessions = { vet: await vet1(), admin: await admin() };
    const none = `it-${run}-none`; // un id que no existe: si algún permiso quedara abierto, no se toca nada real
    const attempts: Record<string, Record<string, unknown>> = {
      closures: { id: none, month: '2099-01' },
      adjustments: { id: none, closure_id: none, vehicle_id: V1, amount: 1, reason: 'x' },
      trips: { id: none, vet_id: sessions.vet.uid, est_id: 'e1', task_id: 't6', start_at: day(12), hours: 3, priority: 4, status: 'Confirmada' },
      trip_billing: { trip_id: none, km: 1, charge: 1, cost: 1, fuel_cost: 0, fixed_cost: 0, price_per_km: 1, min_charge: 1, night_surcharge: 0, fuel_price: 1 },
    };
    for (const [who, s] of Object.entries(sessions)) {
      for (const [table, row] of Object.entries(attempts)) {
        const key = table === 'trip_billing' ? 'trip_id' : 'id';
        const ins = await s.c.from(table).insert(row);
        expect(ins.error, `${who} insert ${table}`).not.toBeNull();
        const upd = await s.c.from(table).update({ [key]: none }).eq(key, none).select();
        expect(upd.error, `${who} update ${table}`).not.toBeNull();
        const del = await s.c.from(table).delete().eq(key, none).select();
        expect(del.error, `${who} delete ${table}`).not.toBeNull();
      }
    }
  });

  it('permisos de las funciones: cada veterinaria cierra solo lo suyo y ve solo su facturación', async () => {
    const [a, b] = await Promise.all([vet1(), vet2()]);
    const mine = await reserve(a.c, a.uid, day(13));
    expect(mine.ok).toBe(true);
    const tripId = mine.trip_id!;
    const close = (cl: SupabaseClient, trip: string, kmReal = 20) => cl.rpc('close_trip', {
      p_cmd: `it-${run}-close-${Math.random().toString(36).slice(2)}`, p_hash: 'h', p_trip: trip, p_km: kmReal, p_fuel_l: 1, p_fuel_amount: 1, p_notes: 'x', p_now: new Date().toISOString(),
    });
    const other = await close(b.c, tripId);
    expect(other.data?.ok).toBe(false);
    const start = await a.c.rpc('start_trip', { p_cmd: `it-${run}-start`, p_hash: 'h', p_trip: tripId, p_now: new Date().toISOString() });
    expect(start.data?.ok).toBe(true);
    const kmBefore = await km(a.c, V1);
    expect((await close(a.c, tripId)).data?.ok).toBe(true);
    expect(await km(a.c, V1)).toBe(kmBefore + 20); // el kilometraje sube solo en el vehículo de prueba
    const seen = await b.c.from('trip_billing').select('trip_id');
    expect((seen.data ?? []).some((r) => r.trip_id === tripId)).toBe(false);
  });

  it('los vehículos reales de la demo no cambiaron de kilometraje', async () => {
    const a = await admin();
    expect(await realKm(a.c)).toBe(realBefore);
  });
});
