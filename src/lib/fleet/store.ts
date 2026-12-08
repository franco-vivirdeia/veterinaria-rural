'use client';
// Estado local de la demo (localStorage). Etapa 1: sin servidor. Cada cambio pasa por `command`, que reproduce
// las garantías que luego dará la base: id de comando, revisión esperada, todo-o-nada y repetición idempotente.
import { useSyncExternalStore } from 'react';
import {
  ACTIVE, DAYS, H, NOW, dayKey, est, estKm, evaluate, fmtDT, freeze, hashOf, monthKey, person, planUrgent, spans, task, veh,
} from './engine';
import { demoRows, emptyState, loadAll } from './db';
import { seedState } from './seed';
import { initSupabase, sb } from './supabase';
import type { Config, Draft, Maintenance, Person, Reason, State, Trip, Vehicle, Equipment, Establishment, Proposal, PlanChange } from './types';

// Estado de la flota: se lee de la base al entrar y cada cambio pasa por `command`, que valida con el motor, actualiza la pantalla
// al instante y guarda en la base lo que cambió (si no se pudo guardar, avisa y vuelve a leer la base).
const serverState = emptyState();
let state: State = serverState;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export function useFleet(): State {
  return useSyncExternalStore(subscribe, () => state, () => serverState);
}
export const getState = () => state;

export type AuthState = { status: 'loading' | 'anon' | 'ready'; userId: string; error: string; notice: string };
const loadingAuth: AuthState = { status: 'loading', userId: '', error: '', notice: '' };
let auth: AuthState = loadingAuth;
const setAuth = (p: Partial<AuthState>) => { auth = { ...auth, ...p }; emit(); };
export const useAuth = () => useSyncExternalStore(subscribe, () => auth, () => loadingAuth);
export const clearNotice = () => setAuth({ notice: '' });

const nobody: Person = { id: '', name: '', role: 'mostrador' };
export function useMe(): Person {
  const s = useFleet();
  const a = useAuth();
  return person(s, a.userId) ?? nobody;
}
const meNow = () => person(state, auth.userId) ?? nobody;

async function refresh() {
  if (!sb() || !auth.userId) return;
  try { state = await loadAll(); setAuth({ status: 'ready', error: '' }); } catch (e) { setAuth({ error: e instanceof Error ? e.message : 'No se pudo leer la base.' }); }
}
let booted = false;
/** Arranca la conexión: recupera la sesión guardada y lee los datos. */
export async function bootFleet(url: string, key: string) {
  if (booted) return;
  booted = true;
  const c = initSupabase(url, key);
  if (!c) { setAuth({ status: 'anon', error: 'Falta configurar la conexión con la base de datos.' }); return; }
  const { data } = await c.auth.getSession();
  if (!data.session) { setAuth({ status: 'anon' }); return; }
  auth = { ...auth, userId: data.session.user.id };
  try { state = await loadAll(); setAuth({ status: 'ready' }); } catch { auth = { ...auth, userId: '' }; setAuth({ status: 'anon', error: 'No se pudo leer la base. Ingresá de nuevo.' }); }
  const again = () => { if (document.visibilityState === 'visible') void refresh(); };
  document.addEventListener('visibilitychange', again);
  setInterval(again, 60_000);
}
export async function signIn(email: string, password: string): Promise<string | null> {
  const c = sb();
  if (!c) return 'Falta configurar la conexión con la base de datos.';
  const { data, error } = await c.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error || !data.user) return 'Email o contraseña incorrectos.';
  auth = { ...auth, userId: data.user.id };
  try { state = await loadAll(); } catch (e) {
    await c.auth.signOut(); auth = { ...auth, userId: '' };
    return `No se pudieron leer los datos (${e instanceof Error ? e.message : 'error'}).`;
  }
  setAuth({ status: 'ready', error: '', notice: '' });
  return null;
}
export async function signOut() {
  await sb()?.auth.signOut();
  state = emptyState();
  setAuth({ status: 'anon', userId: '', notice: '' });
}

/** Carga las salidas, lluvias, ausencias y demás datos de ejemplo en la base (solo administración, solo si no hay salidas). */
export async function loadDemoData(): Promise<Out> {
  const cur = state;
  if (meNow().role !== 'admin') return { ok: false, message: 'Solo Administración puede cargar los datos de ejemplo.' };
  if (cur.trips.length) return { ok: false, message: 'Ya hay salidas cargadas: no se pisa nada.' };
  const d = seedState();
  const byName = (frag: string) => cur.people.find((p) => p.role === 'vet' && p.name.includes(frag))?.id;
  const map: Record<string, string | undefined> = {
    adm: cur.people.find((p) => p.role === 'admin')?.id, mos: cur.people.find((p) => p.role === 'mostrador')?.id,
    vet1: byName('Ferreyra'), vet2: byName('Benítez'), vet3: byName('Ibarra'),
  };
  if (Object.values(map).some((v) => !v)) return { ok: false, message: 'Faltan usuarios de prueba en la base: no se pueden cargar los datos de ejemplo.' };
  const m = (id: string) => (id in map ? map[id]! : id);
  const next: State = {
    ...cur,
    rains: d.rains.map((r) => ({ ...r, actor: m(r.actor) })),
    absences: d.absences.map((a) => ({ ...a, vetId: m(a.vetId) })),
    trips: d.trips.map((t) => ({ ...t, vetId: m(t.vetId), createdBy: m(t.createdBy), commandId: undefined })),
    closures: d.closures.map((c) => ({ ...c, by: m(c.by) })),
    adjustments: d.adjustments.map((a) => ({ ...a, createdBy: m(a.createdBy) })),
    maintLogs: d.maintLogs,
    proposals: d.proposals.map((p) => ({ ...p, createdBy: m(p.createdBy), decidedBy: p.decidedBy ? m(p.decidedBy) : undefined })),
    decisions: d.decisions.map((x) => ({ ...x, actor: m(x.actor) })),
    commands: d.commands.map((c) => ({ ...c, actor: m(c.actor) })),
    events: d.events,
  };
  return rpcCommand('load_demo_data', { p_data: demoRows(next) }, { payload: { demo: true } });
}

export type Out<T = unknown> = { ok: boolean; message: string; data?: T; reasons?: Reason[]; replay?: boolean };


export const monthClosed = (s: State, month: string) => s.closures.some((c) => c.month === month);
const reasonText = (rs: Reason[]) => rs.map((r) => r.text).join(' ');

/** Reserva en la base, en una sola operación: la base valida y confirma todo o nada (etapa 4). */
async function reserveOnServer(a: { id?: string; actor: string; vetId: string; draft: Draft; vehicleId: string | null; equipIds: string[]; displace: string[]; urgent: boolean }): Promise<Out<string>> {
  const c = sb();
  if (!c) return { ok: false, message: 'Sin conexión con la base de datos.' };
  const payload = { v: a.vetId, d: a.draft, veh: a.vehicleId, eq: a.equipIds, dis: a.displace, u: a.urgent };
  const hash = hashOf(payload);
  const id = a.id ?? `cmd-${hash}-${Math.floor(Date.now() / 60_000)}`;
  const { data, error } = await c.rpc('reserve_trip', {
    p_cmd: id, p_hash: hash, p_expected_rev: getState().rev, p_vet: a.vetId, p_est: a.draft.estId, p_task: a.draft.taskId,
    p_start: new Date(a.draft.start).toISOString(), p_hours: a.draft.hours, p_priority: a.draft.priority, p_urgent: a.urgent,
    p_vehicle: a.vehicleId, p_equip: a.equipIds, p_displace: a.displace,
  });
  if (error) {
    console.error('reserve_trip:', error.message);
    const missing = /could not find|does not exist|schema cache/i.test(error.message);
    return { ok: false, message: missing ? 'Falta correr supabase/etapa4.sql en la base: todavía no se puede reservar.' : `No se pudo guardar: ${error.message}. Lo que cargaste sigue en el formulario.` };
  }
  const r = data as { ok: boolean; message: string; trip_id?: string; replay?: boolean };
  await refresh();
  return { ok: r.ok, message: r.message, data: r.trip_id, replay: r.replay };
}

export async function bookTrip(a: { id?: string; actor: string; vetId: string; draft: Draft; vehicleId: string | null }): Promise<Out<string>> {
  const s = getState();
  const ev = a.vehicleId ? evaluate(s, a.draft, a.vehicleId) : { equipIds: [] as string[] };
  return reserveOnServer({ ...a, equipIds: ev.equipIds, displace: [], urgent: false });
}

export async function createUrgent(a: { id?: string; actor: string; vetId: string; draft: Draft; confirmDisplace: boolean }): Promise<Out<string>> {
  const plan = planUrgent(getState(), a.draft);
  if (plan.mode === 'none') return { ok: false, message: 'No hay vehículo apto ni salida que se pueda desplazar.', reasons: plan.reasons.flatMap((x) => x.reasons) };
  if (plan.mode === 'displace' && !a.confirmDisplace) return { ok: false, message: 'Falta confirmar a quién se desplaza.' };
  return reserveOnServer({ ...a, draft: { ...a.draft, priority: 1, urgent: true }, vehicleId: plan.vehicleId, equipIds: plan.equipIds, displace: plan.mode === 'displace' ? plan.displaced.map((d) => d.id) : [], urgent: true });
}


export function startTrip(a: { id?: string; actor: string; tripId: string }) {
  return rpcCommand('start_trip', { p_trip: a.tripId }, { id: a.id, payload: a });
}

/** Llama a una función de la base que valida y guarda todo en una sola operación (etapa 5), y vuelve a leer los datos. */
async function rpcCommand(fn: string, args: Record<string, unknown>, cmd: { id?: string; payload: unknown }): Promise<Out> {
  const c = sb();
  if (!c) return { ok: false, message: 'Sin conexión con la base de datos.' };
  const hash = hashOf(cmd.payload);
  const id = cmd.id ?? `cmd-${hash}-${Math.floor(Date.now() / 60_000)}`;
  const { data, error } = await c.rpc(fn, { p_cmd: id, p_hash: hash, ...args, ...(fn === 'transfer_equip' ? {} : { p_now: new Date(NOW).toISOString() }) });
  if (error) {
    console.error(`${fn}:`, error.message);
    const missing = /could not find|does not exist|schema cache/i.test(error.message);
    return { ok: false, message: missing ? `Falta correr supabase/${fn === 'close_trip' || fn === 'close_month' || fn === 'transfer_equip' || fn === 'apply_plan' || fn === 'reject_plan' ? 'etapa5' : 'etapa6'}.sql en la base: todavía no se puede hacer esto.` : `No se pudo guardar: ${error.message}.` };
  }
  const r = data as { ok: boolean; message: string; replay?: boolean; problems?: string[] };
  await refresh();
  return { ok: r.ok, message: r.message, replay: r.replay, reasons: r.problems?.map((text) => ({ code: 'plan', text })) };
}

export function closeTrip(a: { id?: string; actor: string; tripId: string; realKm: number; fuelL: number; fuelAmount: number; notes: string }) {
  return rpcCommand('close_trip', { p_trip: a.tripId, p_km: a.realKm, p_fuel_l: a.fuelL, p_fuel_amount: a.fuelAmount, p_notes: a.notes }, { id: a.id, payload: a });
}
export function transferEquip(a: { id?: string; actor: string; equipId: string; toVehicleId: string; day: number }) {
  return rpcCommand('transfer_equip', { p_equip: a.equipId, p_to: a.toVehicleId, p_day: new Date(a.day).toISOString() }, { id: a.id, payload: a });
}
export function closeMonth(a: { actor: string; month: string }) {
  return rpcCommand('close_month', { p_month: a.month }, { id: `cierre-${a.month}`, payload: a });
}
export function applyProposal(a: { id?: string; actor: string; proposalId: string; expectedRev: number; reason: string }) {
  return rpcCommand('apply_plan', { p_expected_rev: a.expectedRev, p_proposal: a.proposalId, p_reason: a.reason }, { id: a.id, payload: a });
}
export function rejectProposal(a: { actor: string; proposalId: string; reason: string }) {
  return rpcCommand('reject_plan', { p_proposal: a.proposalId, p_reason: a.reason }, { payload: a });
}

export function addRain(a: { id?: string; actor: string; partido: string; mm: number }) {
  return rpcCommand('add_rain', { p_partido: a.partido, p_mm: a.mm }, { id: a.id, payload: a });
}

export function saveVehicle(a: { id?: string; actor: string; vehicle: Vehicle }) {
  const v = a.vehicle;
  const p_vehicle = { id: v.id, name: v.name, plate: v.plate, model: v.model, traction: v.traction, km: v.km, l100: v.l100, daily: v.daily, fixed_equip: v.fixedEquip, status: v.status, allowed_roads: v.allowedRoads, workshop_until: v.workshopUntil ? new Date(v.workshopUntil).toISOString() : null, status_note: v.statusNote ?? null };
  return rpcCommand('save_vehicle', { p_vehicle }, { id: a.id, payload: a });
}

export function registerMaintenance(a: { id?: string; actor: string; vehicleId: string; mId: string; km: number; cost: number }) {
  return rpcCommand('register_maintenance', { p_maint: a.mId, p_km: a.km, p_cost: a.cost }, { id: a.id, payload: a });
}

export function saveEstablishment(a: { id?: string; actor: string; e: Establishment }) {
  const p_est = { id: a.e.id, name: a.e.name, partido: a.e.partido, km: a.e.km, road: a.e.road, producer: a.e.producer };
  return rpcCommand('save_establishment', { p_est }, { id: a.id, payload: a });
}

export function setEquipStatus(a: { id?: string; actor: string; equipId: string; status: Equipment['status'] }) {
  return rpcCommand('set_equip_status', { p_equip: a.equipId, p_status: a.status }, { id: a.id, payload: a });
}

export function equipLocation(s: State, equipId: string) {
  const done = s.transfers.filter((t) => t.equipId === equipId && t.status === 'Completado').sort((a, b) => b.at - a.at)[0];
  return done ? done.toVehicleId : null;
}



export function resolveAdjustment(a: { id?: string; actor: string; adjId: string; apply: boolean }) {
  return rpcCommand('resolve_adjustment', { p_adj: a.adjId, p_apply: a.apply }, { id: a.id, payload: a });
}

export function saveConfig(a: { id?: string; actor: string; config: Config }) {
  const k = a.config;
  const p_config = { price_per_km: k.pricePerKm, min_charge: k.minCharge, night_surcharge: k.nightSurcharge, fuel_price: k.fuelPrice, rain_hours: k.rainHours, warn_pct: k.warnPct, speed_asphalt: k.speedAsphalt, speed_dirt: k.speedDirt, night_from: k.nightFrom, night_to: k.nightTo };
  return rpcCommand('save_config', { p_config }, { id: a.id, payload: a });
}

// ---------- Comparación de planes ----------
const draftOf = (t: Trip): Draft => ({ estId: t.estId, taskId: t.taskId, start: t.start, hours: t.hours, equip: [], priority: t.priority, urgent: t.urgent });
const absent = (s: State, vetId: string, start: number) => s.absences.find((x) => x.vetId === vetId && start >= x.from && start < x.to);

export function simulate(s: State, p: Proposal) {
  const changed = new Map(p.changes.map((c) => [c.tripId, c]));
  const trips = s.trips.map((t) => { const c = changed.get(t.id); return c ? { ...t, start: c.newStart ?? t.start, vehicleId: c.newVehicleId === undefined ? t.vehicleId : c.newVehicleId } : t; });
  const s2: State = { ...s, trips };
  const conflicts: { tripId: string; texts: string[] }[] = [];
  for (const c of p.changes) {
    const t = trips.find((x) => x.id === c.tripId)!;
    const orig = s.trips.find((x) => x.id === c.tripId)!;
    const texts: string[] = [];
    if (!t.vehicleId) texts.push('La salida queda sin vehículo.');
    else {
      const d = { ...draftOf(t), equip: task(s, t.taskId).equip };
      texts.push(...evaluate(s2, d, t.vehicleId, { ignore: new Set([t.id]) }).reasons.map((r) => r.text));
    }
    const ab = absent(s, t.vetId, t.start);
    if (ab) texts.push(`${person(s, t.vetId)!.name} está ausente (${ab.reason}).`);
    if (texts.length) conflicts.push({ tripId: t.id, texts });
  }
  const scope = (list: Trip[]) => list.filter((t) => p.changes.some((c) => c.tripId === t.id));
  const sat = (list: Trip[]) => scope(list).filter((t) => ['Confirmada', 'En curso'].includes(t.status) && t.vehicleId).length;
  const total = scope(s.trips).length;
  const before = { satisfied: sat(s.trips), pending: total - sat(s.trips) };
  const after = { satisfied: total - conflicts.length - (before.pending - 0 > 0 ? 0 : 0), pending: conflicts.length };
  return { conflicts, before, after, total, trips };
}


// ---------- Excepciones ----------
export type Exc = { key: string; tripId: string; type: 'bloqueo' | 'ausencia' | 'mantenimiento' | 'cambio de demanda'; cause: string; vehicleIds: string[]; vehicleAlts: string[]; vetAlts: string[] };
export function exceptions(s: State): Exc[] {
  const out: Exc[] = [];
  const decided = new Set(s.decisions.map((d) => d.exceptionKey));
  for (const t of s.trips) {
    if (t.start < NOW || !['Confirmada', 'En revisión'].includes(t.status)) continue;
    const vid = t.vehicleId ?? t.prevVehicleId;
    const d = { ...draftOf(t), equip: task(s, t.taskId).equip };
    const alts = s.vehicles.filter((v) => v.id !== vid && evaluate(s, d, v.id, { ignore: new Set([t.id]) }).ok).map((v) => v.id);
    const vetAlts = s.people.filter((p) => p.role === 'vet' && p.id !== t.vetId && !absent(s, p.id, t.start)).map((p) => p.id);
    const push = (type: Exc['type'], cause: string) => { const key = `${t.id}:${type}`; if (!decided.has(key)) out.push({ key, tripId: t.id, type, cause, vehicleIds: vid ? [vid] : [], vehicleAlts: alts, vetAlts }); };
    if (vid) {
      const rs = evaluate(s, d, vid, { ignore: new Set([t.id]) }).reasons;
      const maint = rs.filter((r) => r.code.startsWith('mant'));
      const block = rs.filter((r) => ['estado', 'lluvia', 'camino'].includes(r.code));
      if (maint.length) push('mantenimiento', reasonText(maint));
      if (block.length) push('bloqueo', reasonText(block));
    }
    const ab = absent(s, t.vetId, t.start);
    if (ab) push('ausencia', `${person(s, t.vetId)!.name} no está: ${ab.reason}.`);
    if (t.demandNote) push('cambio de demanda', t.demandNote);
  }
  return out;
}

export function resolveException(a: { id?: string; actor: string; ex: Exc; action: 'vehiculo' | 'veterinario' | 'mantener' | 'reprogramar'; target?: string; reason: string }) {
  const s = getState();
  const t = s.trips.find((x) => x.id === a.ex.tripId);
  // Para cambiar de vehículo, el motor elige los equipos; la base vuelve a validar todo antes de guardar.
  let equip: string[] = [];
  if (a.action === 'vehiculo' && t && a.target) {
    const ev = evaluate(s, { ...draftOf(t), equip: task(s, t.taskId).equip }, a.target, { ignore: new Set([t.id]) });
    if (!ev.ok) return Promise.resolve<Out>({ ok: false, message: `La alternativa ya no es viable: ${reasonText(ev.reasons)}`, reasons: ev.reasons });
    equip = ev.equipIds;
  }
  return rpcCommand('resolve_exception', { p_key: a.ex.key, p_trip: a.ex.tripId, p_action: a.action, p_target: a.target ?? null, p_equip: equip, p_reason: a.reason }, { id: a.id, payload: { ...a, ex: a.ex.key } });
}

export function dayLabel(ms: number) { return `${DAYS[new Date(ms - 3 * H).getUTCDay()]} ${dayKey(ms).slice(8)}`; }
export { spans, estKm };
export type { PlanChange };
