'use client';
// Estado local de la demo (localStorage). Etapa 1: sin servidor. Cada cambio pasa por `command`, que reproduce
// las garantías que luego dará la base: id de comando, revisión esperada, todo-o-nada y repetición idempotente.
import { useSyncExternalStore } from 'react';
import {
  ACTIVE, DAYS, H, NOW, dayKey, est, estKm, evaluate, fmtDT, freeze, hashOf, monthKey, person, planUrgent, spans, task, veh,
} from './engine';
import { emptyState, loadAll, persist } from './db';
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

/** Guarda en la base lo que cambió; si falla, avisa y vuelve a leer la base para que la pantalla muestre lo real. */
function commit(prev: State, next: State) {
  state = next;
  emit();
  void persist(prev, next, meNow()).then(async (err) => {
    if (!err) return;
    console.error('No se pudo guardar:', err);
    await refresh();
    setAuth({ notice: `No se pudo guardar el cambio (${err}). Se recargaron los datos de la base.` });
  }).catch(() => setAuth({ notice: 'No se pudo guardar el cambio: sin conexión con la base.' }));
}

/** Carga las salidas, lluvias, ausencias y demás datos de ejemplo en la base (solo administración, solo si no hay salidas). */
export function loadDemoData(): Out {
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
  commit(cur, next);
  return { ok: true, message: 'Datos de ejemplo cargados en la base.' };
}

export type Out<T = unknown> = { ok: boolean; message: string; data?: T; reasons?: Reason[]; replay?: boolean };
type Fn<T> = (s: State) => { ok: boolean; message: string; next?: State; data?: T; reasons?: Reason[]; events?: { entity: string; entityId: string; from: string; to: string; effect: string; reason?: string }[] };
type Meta = { id?: string; type: string; entity: string; actor: string; expectedRev?: number | null; payload: unknown };

export function command<T = unknown>(m: Meta, fn: Fn<T>): Out<T> {
  const cur = getState();
  const hash = hashOf(m.payload);
  const id = m.id ?? `cmd-${hash}-${Math.floor(Date.now() / 60_000)}`;
  const prev = cur.commands.find((c) => c.id === id && c.status === 'aplicado');
  if (prev) {
    if (prev.hash !== hash) return { ok: false, message: `El id de comando ${id} ya se usó con otros datos: se rechaza sin cambios.` };
    return { ok: true, message: `${prev.message} (Comando repetido: no se duplicó nada.)`, replay: true };
  }
  const base = { id, type: m.type, entity: m.entity, actor: m.actor, at: Date.now(), expectedRev: m.expectedRev ?? null, payload: JSON.stringify(m.payload), hash };
  const reject = (message: string, next?: State, reasons?: Reason[]): Out<T> => {
    const s = next ?? cur;
    commit(cur, { ...s, commands: [...s.commands, { ...base, id: `${id}!${Date.now().toString(36)}`, status: 'rechazado', rev: null, message }] });
    return { ok: false, message, reasons };
  };
  if (m.expectedRev != null && m.expectedRev !== cur.rev)
    return reject(`La agenda cambió (revisión ${cur.rev}, esperabas ${m.expectedRev}). Recargá y volvé a intentar: no se tocó nada.`);
  const r = fn(cur);
  if (!r.ok) return reject(r.message, r.next, r.reasons);
  const rev = cur.rev + 1;
  const s = r.next ?? cur;
  commit(cur, {
    ...s, rev,
    commands: [...s.commands, { ...base, status: 'aplicado', rev, message: r.message }],
    events: [...s.events, ...(r.events ?? []).map((e, i) => ({ ...e, id: `ev-${Date.now().toString(36)}${i}${Math.random().toString(36).slice(2, 5)}`, commandId: id, at: Date.now() }))],
  });
  return { ok: true, message: r.message, data: r.data };
}

export const monthClosed = (s: State, month: string) => s.closures.some((c) => c.month === month);
const nextTripId = (s: State) => `S-${String(Math.max(0, ...s.trips.map((t) => Number(/^S-(\d+)$/.exec(t.id)?.[1] ?? 0))) + 1).padStart(3, '0')}`;
const uid = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const reasonText = (rs: Reason[]) => rs.map((r) => r.text).join(' ');
const can = (s: State, actor: string, roles: string[]) => roles.includes(person(s, actor)?.role ?? '');
const NO = (what: string) => ({ ok: false, message: `Tu rol no puede ${what}.` });

export function bookTrip(a: { id?: string; actor: string; vetId: string; draft: Draft; vehicleId: string | null }) {
  return command({ id: a.id, type: 'reservar-salida', entity: 'Salida', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin', 'vet', 'mostrador'])) return NO('reservar');
    if (monthClosed(s, monthKey(a.draft.start))) return { ok: false, message: 'Ese mes está cerrado: es de solo lectura.' };
    const id = nextTripId(s);
    const base: Trip = { id, vetId: a.vetId, estId: a.draft.estId, taskId: a.draft.taskId, start: a.draft.start, hours: a.draft.hours, priority: a.draft.priority, urgent: a.draft.urgent, vehicleId: null, equipIds: [], status: 'Pedida', createdBy: a.actor };
    if (!a.vehicleId) return { ok: true, message: `Salida ${id} pedida, todavía sin vehículo.`, next: { ...s, trips: [...s.trips, base] }, data: id, events: [{ entity: 'Salida', entityId: id, from: '—', to: 'Pedida', effect: 'Salida pedida sin vehículo' }] };
    const ev = evaluate(s, a.draft, a.vehicleId);
    if (!ev.ok) return { ok: false, message: `No sale: ${reasonText(ev.reasons)}`, reasons: ev.reasons };
    const t: Trip = { ...base, vehicleId: a.vehicleId, equipIds: ev.equipIds, status: 'Confirmada' };
    return { ok: true, message: `Salida ${id} confirmada en ${veh(s, a.vehicleId)!.name}.`, next: { ...s, trips: [...s.trips, t] }, data: id,
      events: [{ entity: 'Salida', entityId: id, from: 'Pedida', to: 'Confirmada', effect: `${veh(s, a.vehicleId)!.name} y ${ev.equipIds.length} equipo(s) reservados` }] };
  });
}

export function createUrgent(a: { id?: string; actor: string; vetId: string; draft: Draft; confirmDisplace: boolean }) {
  return command({ id: a.id, type: 'urgencia', entity: 'Salida', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin', 'mostrador'])) return NO('cargar urgencias');
    const plan = planUrgent(s, a.draft);
    if (plan.mode === 'none') return { ok: false, message: 'No hay vehículo apto ni salida que se pueda desplazar.', reasons: plan.reasons.flatMap((x) => x.reasons) };
    if (plan.mode === 'displace' && !a.confirmDisplace) return { ok: false, message: 'Falta confirmar a quién se desplaza.' };
    const id = nextTripId(s);
    const t: Trip = { id, vetId: a.vetId, estId: a.draft.estId, taskId: a.draft.taskId, start: a.draft.start, hours: a.draft.hours, priority: 1, urgent: true, vehicleId: plan.vehicleId, equipIds: plan.equipIds, status: 'Confirmada', createdBy: a.actor };
    const ids = plan.mode === 'displace' ? plan.displaced.map((d) => d.id) : [];
    const trips = s.trips.map((x) => ids.includes(x.id)
      ? { ...x, status: 'Reprogramada' as const, prevVehicleId: x.vehicleId, vehicleId: null, equipIds: [], reason: `Desplazada por la urgencia ${id} (prioridad 1): ${task(s, a.draft.taskId).name} en ${est(s, a.draft.estId).name}, ${fmtDT(a.draft.start)}.` }
      : x);
    return { ok: true, message: ids.length ? `Urgencia ${id} en ${veh(s, plan.vehicleId)!.name}. Reprogramadas: ${ids.join(', ')}.` : `Urgencia ${id} sale en ${veh(s, plan.vehicleId)!.name}.`, next: { ...s, trips: [...trips, t] }, data: id,
      events: [{ entity: 'Salida', entityId: id, from: 'Pedida', to: 'Confirmada', effect: `Urgencia en ${veh(s, plan.vehicleId)!.name}` }, ...ids.map((d) => ({ entity: 'Salida', entityId: d, from: 'Confirmada', to: 'Reprogramada', effect: `Liberó ${veh(s, plan.vehicleId)!.name}`, reason: `Urgencia ${id}` }))] };
  });
}

/** Si un vehículo dejó de ser apto, sus reservas futuras pasan a En revisión. */
function revalidate(s: State, vehicleId: string): State {
  const trips = s.trips.map((t) => {
    if (t.vehicleId !== vehicleId || t.status !== 'Confirmada' || t.start < NOW) return t;
    const ev = evaluate(s, { estId: t.estId, taskId: t.taskId, start: t.start, hours: t.hours, equip: [], priority: t.priority, urgent: t.urgent }, vehicleId, { ignore: new Set([t.id]) });
    const hard = ev.reasons.filter((r) => ['estado', 'mant-km', 'mant-fecha', 'mant-limite'].includes(r.code));
    return hard.length ? { ...t, status: 'En revisión' as const, prevVehicleId: vehicleId, vehicleId: null, equipIds: [], reason: reasonText(hard) } : t;
  });
  return { ...s, trips };
}

export function startTrip(a: { actor: string; id: string }) {
  return command({ type: 'salir', entity: 'Salida', actor: a.actor, payload: a }, (s) => {
    const t = s.trips.find((x) => x.id === a.id);
    if (!t || t.status !== 'Confirmada') return { ok: false, message: 'Solo una salida Confirmada puede pasar a En curso.' };
    if (t.vetId !== a.actor && !can(s, a.actor, ['admin'])) return { ok: false, message: 'Solo podés mover tus propias salidas.' };
    return { ok: true, message: `Salida ${t.id} en curso.`, next: { ...s, trips: s.trips.map((x) => (x.id === t.id ? { ...x, status: 'En curso' as const } : x)) }, events: [{ entity: 'Salida', entityId: t.id, from: 'Confirmada', to: 'En curso', effect: 'Salió de la veterinaria' }] };
  });
}

export function closeTrip(a: { id?: string; actor: string; tripId: string; realKm: number; fuelL: number; fuelAmount: number; notes: string }) {
  return command({ id: a.id, type: 'cerrar-salida', entity: 'Salida', actor: a.actor, payload: a }, (s) => {
    const t = s.trips.find((x) => x.id === a.tripId);
    if (!t) return { ok: false, message: 'La salida no existe.' };
    if (t.vetId !== a.actor && !can(s, a.actor, ['admin'])) return { ok: false, message: 'Solo podés cerrar tus propias salidas.' };
    if (monthClosed(s, monthKey(t.start))) return { ok: false, message: 'Ese mes está cerrado: es de solo lectura.' };
    if (t.status !== 'En curso') return { ok: false, message: 'Primero la salida tiene que estar En curso.' };
    if (!(a.realKm > 0)) return { ok: false, message: 'Cargá los kilómetros reales (más de 0).' };
    const closed: Trip = { ...t, status: 'Cerrada', realKm: a.realKm, fuelL: a.fuelL, fuelAmount: a.fuelAmount, notes: a.notes };
    closed.frozen = freeze(s, closed, a.realKm);
    let next: State = { ...s, trips: s.trips.map((x) => (x.id === t.id ? closed : x)), vehicles: s.vehicles.map((v) => (v.id === t.vehicleId ? { ...v, km: v.km + a.realKm } : v)) };
    next = revalidate(next, t.vehicleId!);
    return { ok: true, message: `Salida ${t.id} cerrada: ${a.realKm} km. ${veh(next, t.vehicleId)!.name} ahora tiene ${(veh(s, t.vehicleId)!.km + a.realKm).toLocaleString('es-AR')} km.`, next, data: closed,
      events: [{ entity: 'Salida', entityId: t.id, from: 'En curso', to: 'Cerrada', effect: `+${a.realKm} km al vehículo; traslado ${closed.frozen.charge}` }] };
  });
}

export function addRain(a: { actor: string; partido: string; mm: number }) {
  return command({ type: 'cargar-lluvia', entity: 'Lluvia', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin', 'mostrador'])) return NO('cargar lluvia');
    if (!(a.mm > 0)) return { ok: false, message: 'Los milímetros tienen que ser más de 0.' };
    const id = uid('r');
    return { ok: true, message: `Lluvia de ${a.mm} mm en ${a.partido}: tierra intransitable para 4x2 por ${s.config.rainHours} h.`, next: { ...s, rains: [...s.rains, { id, partido: a.partido, mm: a.mm, at: NOW, actor: a.actor }] },
      events: [{ entity: 'Lluvia', entityId: id, from: '—', to: 'Cargada', effect: `Tierra de ${a.partido} bloqueada para 4x2` }] };
  });
}

export function saveVehicle(a: { actor: string; vehicle: Vehicle }) {
  return command({ type: 'editar-vehiculo', entity: 'Vehículo', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin'])) return NO('editar vehículos');
    const exists = s.vehicles.some((v) => v.id === a.vehicle.id);
    let next = { ...s, vehicles: exists ? s.vehicles.map((v) => (v.id === a.vehicle.id ? a.vehicle : v)) : [...s.vehicles, a.vehicle] };
    next = revalidate(next, a.vehicle.id);
    return { ok: true, message: `${a.vehicle.name} guardado.`, next, events: [{ entity: 'Vehículo', entityId: a.vehicle.id, from: exists ? veh(s, a.vehicle.id)!.status : '—', to: a.vehicle.status, effect: 'Ficha actualizada' }] };
  });
}

export function registerMaintenance(a: { actor: string; vehicleId: string; mId: string; km: number; cost: number }) {
  return command({ type: 'mantenimiento-hecho', entity: 'Mantenimiento', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin'])) return NO('registrar mantenimientos');
    const m = s.maintenances.find((x) => x.id === a.mId);
    if (!m || !(a.km > 0)) return { ok: false, message: 'Cargá los kilómetros del mantenimiento.' };
    const upd: Maintenance = { ...m, dueKm: m.intervalKm ? a.km + m.intervalKm : m.dueKm, dueDate: m.intervalDays ? NOW + m.intervalDays * 24 * H : m.dueDate };
    return { ok: true, message: `${m.type} registrado: el contador arranca desde ${a.km.toLocaleString('es-AR')} km.`,
      next: { ...s, maintenances: s.maintenances.map((x) => (x.id === m.id ? upd : x)), maintLogs: [...s.maintLogs, { id: uid('l'), vehicleId: m.vehicleId, type: m.type, date: NOW, km: a.km, cost: a.cost }] },
      events: [{ entity: 'Mantenimiento', entityId: m.id, from: 'Vencido o próximo', to: 'Al día', effect: `Nuevo vencimiento: ${upd.dueKm ?? ''} km` }] };
  });
}

export function saveEstablishment(a: { actor: string; e: Establishment }) {
  return command({ type: 'editar-establecimiento', entity: 'Establecimiento', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin', 'mostrador'])) return NO('editar establecimientos');
    if (!a.e.name.trim() || !(a.e.km > 0)) return { ok: false, message: 'Poné nombre y una distancia mayor a 0 km.' };
    const exists = s.establishments.some((x) => x.id === a.e.id);
    return { ok: true, message: `${a.e.name} guardado.`, next: { ...s, establishments: exists ? s.establishments.map((x) => (x.id === a.e.id ? a.e : x)) : [...s.establishments, a.e] } };
  });
}

export function setEquipStatus(a: { actor: string; id: string; status: Equipment['status'] }) {
  return command({ type: 'estado-equipo', entity: 'Equipo', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin'])) return NO('cambiar el estado de un equipo');
    return { ok: true, message: 'Estado del equipo actualizado.', next: { ...s, equipment: s.equipment.map((q) => (q.id === a.id ? { ...q, status: a.status } : q)) } };
  });
}

export function equipLocation(s: State, equipId: string) {
  const done = s.transfers.filter((t) => t.equipId === equipId && t.status === 'Completado').sort((a, b) => b.at - a.at)[0];
  return done ? done.toVehicleId : null;
}

export function transferEquip(a: { id?: string; actor: string; equipId: string; toVehicleId: string; day: number }) {
  return command({ id: a.id, type: 'trasladar-equipo', entity: 'Equipo', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin', 'mostrador'])) return NO('trasladar equipos');
    const q = s.equipment.find((x) => x.id === a.equipId)!;
    const to = veh(s, a.toVehicleId)!;
    const from = equipLocation(s, q.id);
    const tid = uid('tr');
    const fail = (reason: string) => ({ ok: false, message: `Traslado fallido: ${reason} ${q.name} se queda en ${from ? veh(s, from)!.name : 'el local'}.`,
      next: { ...s, transfers: [...s.transfers, { id: tid, equipId: q.id, fromVehicleId: from, toVehicleId: a.toVehicleId, at: a.day, status: 'Fallido' as const, reason, actor: a.actor, commandId: a.id ?? '' }] } });
    if (q.status !== 'Apto') return fail(`${q.name} está ${q.status}.`);
    if (q.only4x4 && to.traction === '4x2') return fail('el cepo portátil solo viaja en 4x4.');
    const day0 = a.day, day1 = a.day + 24 * H;
    const hold = s.trips.find((t) => t.equipIds.includes(q.id) && ACTIVE.includes(t.status) && t.vehicleId !== a.toVehicleId && t.start >= day0 && t.start < day1);
    if (hold) return fail(`${q.name} está asignado a la salida ${hold.id} en ${veh(s, hold.vehicleId)!.name} ese día.`);
    return { ok: true, message: `${q.name} viaja en ${to.name}. Un solo lugar a la vez: no se duplicó inventario.`,
      next: { ...s, transfers: [...s.transfers, { id: tid, equipId: q.id, fromVehicleId: from, toVehicleId: a.toVehicleId, at: a.day, status: 'Completado' as const, actor: a.actor, commandId: a.id ?? '' }] },
      events: [{ entity: 'Equipo', entityId: q.id, from: from ? veh(s, from)!.name : 'Local', to: to.name, effect: 'Traslado entre camionetas' }] };
  });
}

export function closeMonth(a: { actor: string; month: string }) {
  return command({ id: `cierre-${a.month}`, type: 'cierre-mensual', entity: 'Mes', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin'])) return NO('cerrar el mes');
    if (monthClosed(s, a.month)) return { ok: false, message: 'Ese mes ya está cerrado.' };
    const open = s.trips.filter((t) => monthKey(t.start) === a.month && ['En curso', 'Confirmada', 'Pedida'].includes(t.status) && t.start < NOW);
    if (open.length) return { ok: false, message: `Quedan ${open.length} salidas sin cerrar (${open.map((t) => t.id).join(', ')}).` };
    return { ok: true, message: `Mes ${a.month} cerrado: solo lectura.`, next: { ...s, closures: [...s.closures, { id: uid('c'), month: a.month, closedAt: NOW, by: a.actor, commandId: `cierre-${a.month}` }] },
      events: [{ entity: 'Mes', entityId: a.month, from: 'Abierto', to: 'Cerrado', effect: 'Costos y cobros congelados' }] };
  });
}

export function resolveAdjustment(a: { actor: string; id: string; apply: boolean }) {
  return command({ type: 'ajuste-cierre', entity: 'Ajuste', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin'])) return NO('resolver ajustes');
    const aj = s.adjustments.find((x) => x.id === a.id);
    if (!aj || aj.status !== 'pendiente') return { ok: false, message: 'El ajuste ya fue resuelto.' };
    return { ok: true, message: a.apply ? 'Ajuste aplicado como movimiento vinculado al cierre.' : 'Ajuste rechazado.', next: { ...s, adjustments: s.adjustments.map((x) => (x.id === a.id ? { ...x, status: a.apply ? 'aplicado' : 'rechazado' } : x)) } };
  });
}

export function saveConfig(a: { actor: string; config: Config }) {
  return command({ type: 'configuracion', entity: 'Configuración', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin'])) return NO('cambiar la configuración');
    return { ok: true, message: 'Configuración guardada. Las salidas cerradas conservan sus precios.', next: { ...s, config: a.config } };
  });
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

export function applyProposal(a: { id?: string; actor: string; proposalId: string; expectedRev: number; reason: string }) {
  return command({ id: a.id, type: 'aplicar-plan', entity: 'Propuesta', actor: a.actor, expectedRev: a.expectedRev, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin', 'mostrador'])) return NO('aplicar planes');
    const p = s.proposals.find((x) => x.id === a.proposalId);
    if (!p || p.status !== 'pendiente') return { ok: false, message: 'La propuesta ya fue resuelta.' };
    if (!a.reason.trim()) return { ok: false, message: 'Escribí el motivo de la decisión.' };
    const sim = simulate(s, p);
    if (sim.conflicts.length) return { ok: false, message: 'No se aplica: la validación final encontró conflictos. La agenda sigue igual.', reasons: sim.conflicts.flatMap((c) => c.texts.map((text) => ({ code: 'plan', text: `${c.tripId}: ${text}` }))) };
    const ids = new Set(p.changes.map((c) => c.tripId));
    const trips = sim.trips.map((t) => (ids.has(t.id) && t.status === 'En revisión' ? t : t));
    return { ok: true, message: `Plan ${p.id} aplicado.`, next: { ...s, trips, proposals: s.proposals.map((x) => (x.id === p.id ? { ...x, status: 'aplicada', decidedBy: a.actor, decisionReason: a.reason, decidedAt: NOW } : x)) },
      events: p.changes.map((c) => ({ entity: 'Salida', entityId: c.tripId, from: 'Plan activo', to: `Plan ${p.id}`, effect: `Cambio de ${c.newStart ? 'horario' : 'vehículo'}`, reason: a.reason })) };
  });
}
export function rejectProposal(a: { actor: string; proposalId: string; reason: string }) {
  return command({ type: 'rechazar-plan', entity: 'Propuesta', actor: a.actor, payload: a }, (s) => {
    if (!can(s, a.actor, ['admin', 'mostrador'])) return NO('rechazar planes');
    if (!a.reason.trim()) return { ok: false, message: 'Escribí el motivo del rechazo.' };
    return { ok: true, message: 'Propuesta rechazada.', next: { ...s, proposals: s.proposals.map((x) => (x.id === a.proposalId ? { ...x, status: 'rechazada', decidedBy: a.actor, decisionReason: a.reason, decidedAt: NOW } : x)) } };
  });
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

export function resolveException(a: { actor: string; ex: Exc; action: 'vehiculo' | 'veterinario' | 'mantener' | 'reprogramar'; target?: string; reason: string }) {
  return command({ type: 'resolver-excepcion', entity: 'Excepción', actor: a.actor, payload: { ...a, ex: a.ex.key } }, (s) => {
    if (!can(s, a.actor, ['admin', 'mostrador'])) return NO('aplicar una solución (solo coordinación o administración)');
    if (!a.reason.trim()) return { ok: false, message: 'Escribí el motivo: toda decisión queda registrada.' };
    const t = s.trips.find((x) => x.id === a.ex.tripId)!;
    let nt: Trip = t;
    let change = '';
    if (a.action === 'vehiculo') {
      const ev = evaluate(s, { ...draftOf(t), equip: task(s, t.taskId).equip }, a.target!, { ignore: new Set([t.id]) });
      if (!ev.ok) return { ok: false, message: `La alternativa ya no es viable: ${reasonText(ev.reasons)}`, reasons: ev.reasons };
      nt = { ...t, vehicleId: a.target!, equipIds: ev.equipIds, status: 'Confirmada', reason: undefined };
      change = `${veh(s, t.vehicleId ?? t.prevVehicleId)?.name ?? '—'} → ${veh(s, a.target)!.name}`;
    } else if (a.action === 'veterinario') {
      nt = { ...t, vetId: a.target! };
      change = `${person(s, t.vetId)!.name} → ${person(s, a.target!)!.name}`;
    } else if (a.action === 'mantener') {
      nt = { ...t, demandNote: undefined };
      change = 'Se acepta el cambio de demanda y se mantiene la reserva';
    } else {
      nt = { ...t, status: 'Reprogramada', prevVehicleId: t.vehicleId ?? t.prevVehicleId, vehicleId: null, equipIds: [], reason: a.reason };
      change = 'Pasa a Reprogramada';
    }
    return { ok: true, message: `Decisión registrada para ${t.id}.`, next: { ...s, trips: s.trips.map((x) => (x.id === t.id ? nt : x)),
      decisions: [...s.decisions, { id: uid('d'), exceptionKey: a.ex.key, tripId: t.id, actor: a.actor, reason: a.reason, change, at: NOW }] },
      events: [{ entity: 'Salida', entityId: t.id, from: t.status, to: nt.status, effect: change, reason: a.reason }] };
  });
}

export function dayLabel(ms: number) { return `${DAYS[new Date(ms - 3 * H).getUTCDay()]} ${dayKey(ms).slice(8)}`; }
export { spans, estKm };
export type { PlanChange };
