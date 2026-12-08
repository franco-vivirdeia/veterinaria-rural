// Motor de reglas: funciones puras, sin pantallas. Reloj, unidades y redondeos fijos acá.
import type {
  Config, Draft, EquipKind, Equipment, Establishment, Frozen, Maintenance, Reason, State, Trip, Vehicle,
} from './types';

export const H = 3_600_000;
const OFFSET = -3 * H; // Argentina, sin horario de verano
/** Reloj fijo de la demo: lunes 7 de diciembre de 2026, 09:00. */
export const NOW = Date.parse('2026-12-07T09:00:00-03:00');
export const at = (iso: string) => Date.parse(`${iso}-03:00`);
const loc = (ms: number) => new Date(ms + OFFSET);
export const dayKey = (ms: number) => loc(ms).toISOString().slice(0, 10);
export const monthKey = (ms: number) => dayKey(ms).slice(0, 7);
export const hourOf = (ms: number) => loc(ms).getUTCHours() + loc(ms).getUTCMinutes() / 60;
export const dow = (ms: number) => loc(ms).getUTCDay();
export const startOfDay = (ms: number) => at(`${dayKey(ms)}T00:00`);
export const round = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
export const mondayOf = (ms: number) => startOfDay(ms) - ((dow(ms) + 6) % 7) * 24 * H;
export const ACTIVE = ['Confirmada', 'En curso', 'Cerrada'];

export const EQUIP_LABEL: Record<EquipKind, string> = {
  ecografo: 'ecógrafo', termo: 'termo de semen', cepo: 'cepo portátil', cirugia: 'caja de cirugía mayor', partos: 'caja de partos',
};

export const MAINT_LABEL: Record<string, string> = { Service: 'el service', Cubiertas: 'la rotación de cubiertas', Frenos: 'la revisión de frenos', VTV: 'la VTV', Seguro: 'el seguro' };
export const speed = (road: string, c: Config) => (road === 'asfalto' ? c.speedAsphalt : c.speedDirt);
export const travelH = (e: Establishment, c: Config) => e.km / speed(e.road, c);
export const estKm = (e: Establishment) => e.km * 2;
export function spans(t: { start: number; hours: number }, e: Establishment, c: Config) {
  const tr = travelH(e, c);
  return {
    trip: [t.start, t.start + (2 * tr + t.hours) * H] as const,
    task: [t.start + tr * H, t.start + (tr + t.hours) * H] as const,
    totalHours: 2 * tr + t.hours,
  };
}
const overlap = (a: readonly [number, number], b: readonly [number, number]) => a[0] < b[1] && b[0] < a[1];

export const est = (s: State, id: string) => s.establishments.find((e) => e.id === id)!;
export const veh = (s: State, id: string | null | undefined) => s.vehicles.find((v) => v.id === id);
export const person = (s: State, id: string) => s.people.find((p) => p.id === id);
export const task = (s: State, id: string) => s.tasks.find((t) => t.id === id)!;

export function monthKm(s: State, vehicleId: string, month: string) {
  return s.trips
    .filter((t) => t.vehicleId === vehicleId && ACTIVE.includes(t.status) && monthKey(t.start) === month)
    .reduce((a, t) => a + (t.realKm ?? estKm(est(s, t.estId))), 0);
}

export function rainFor(s: State, e: Establishment, when: number) {
  return s.rains.find((r) => r.partido === e.partido && r.at <= when && when < r.at + s.config.rainHours * H);
}

export type MaintState = {
  m: Maintenance; state: 'vencido' | 'proximo' | 'ok'; kmLeft?: number; daysLeft?: number; text: string;
};
export function maintState(s: State, m: Maintenance, when = NOW): MaintState {
  const v = veh(s, m.vehicleId)!;
  const warn = s.config.warnPct / 100;
  let state: MaintState['state'] = 'ok';
  const bits: string[] = [];
  let kmLeft: number | undefined;
  let daysLeft: number | undefined;
  if (m.dueKm != null) {
    kmLeft = m.dueKm - v.km;
    if (kmLeft <= 0) { state = 'vencido'; bits.push(`vencido hace ${-kmLeft} km`); }
    else {
      bits.push(`a ${kmLeft} km`);
      if (m.intervalKm && kmLeft / m.intervalKm < warn) state = 'proximo';
    }
  }
  if (m.dueDate != null) {
    daysLeft = Math.ceil((m.dueDate - when) / (24 * H));
    if (daysLeft <= 0) { state = 'vencido'; bits.push(`vencido hace ${-daysLeft} días`); }
    else {
      bits.push(`faltan ${daysLeft} días`);
      if (state !== 'vencido' && m.intervalDays && daysLeft / m.intervalDays < warn) state = 'proximo';
    }
  }
  return { m, state, kmLeft, daysLeft, text: bits.join(' · ') };
}

type Opts = { ignore?: Set<string> };

/** Un vehículo es apto para una salida solo si se cumplen todas las reglas a la vez. */
export function evaluate(s: State, d: Draft, vehicleId: string, o: Opts = {}) {
  const ignore = o.ignore ?? new Set<string>();
  const v = veh(s, vehicleId)!;
  const e = est(s, d.estId);
  const reasons: Reason[] = [];
  const km = estKm(e);
  const R = (code: string, text: string, tripIds?: string[]) => reasons.push({ code, text, tripIds });

  if (v.status !== 'Disponible') R('estado', `${v.name} está ${v.status}${v.statusNote ? ` (${v.statusNote})` : ''}.`);
  for (const m of s.maintenances.filter((x) => x.vehicleId === v.id)) {
    const ms = maintState(s, m, d.start);
    if (m.dueKm != null && v.km >= m.dueKm) R('mant-km', `${v.name} tiene vencid${m.type === 'Service' || m.type === 'Seguro' ? 'o' : 'a'} ${MAINT_LABEL[m.type]} por kilómetros (${m.dueKm.toLocaleString('es-AR')} km).`);
    else if (m.dueKm != null && m.dueKm - v.km < km && (m.type === 'Service' || m.type === 'Cubiertas' || m.type === 'Frenos'))
      R('mant-limite', `${v.name} tiene ${MAINT_LABEL[m.type]} a ${m.dueKm - v.km} km y esta salida suma ${km}.`);
    if (m.dueDate != null && ms.daysLeft != null && ms.daysLeft <= 0 && m.dueDate <= d.start)
      R('mant-fecha', `${v.name} tiene vencid${m.type === 'Service' || m.type === 'Seguro' ? 'o' : 'a'} ${MAINT_LABEL[m.type]} por fecha.`);
  }
  if (!v.allowedRoads.includes(e.road)) R('camino', `${v.name} no entra a caminos de ${e.road}.`);
  else if (e.road === 'tierra' && v.traction === '4x2') {
    const r = rainFor(s, e, d.start);
    if (r) R('lluvia', `${v.name} es 4x2 y llovieron ${r.mm} mm en ${e.partido}: camino de tierra intransitable hasta el ${fmtDay(r.at + s.config.rainHours * H)}.`);
  }
  const sp = spans(d, e, s.config);
  const clash = s.trips.filter((t) => t.vehicleId === v.id && ACTIVE.includes(t.status) && !ignore.has(t.id) &&
    overlap(sp.trip, spans(t, est(s, t.estId), s.config).trip));
  if (clash.length) R('solapa', `${v.name} ya tiene una salida en ese horario (${clash.map((t) => task(s, t.taskId).name).join(', ')}).`, clash.map((t) => t.id));

  // Equipos: uno libre y apto por cada tipo pedido, en el horario de la tarea
  const equipIds: string[] = [];
  for (const kind of d.equip) {
    if (kind === 'cepo' && v.traction === '4x2') { R('cepo', `El cepo portátil solo viaja en camionetas 4x4 y ${v.name} es 4x2.`); continue; }
    const pool = s.equipment.filter((q) => q.kind === kind);
    const aptos = pool.filter((q) => q.status === 'Apto');
    const holders = (q: Equipment) => s.trips.filter((t) => t.equipIds.includes(q.id) && ACTIVE.includes(t.status) &&
      !ignore.has(t.id) && overlap(sp.task, spans(t, est(s, t.estId), s.config).task));
    const free = aptos.find((q) => !equipIds.includes(q.id) && holders(q).length === 0);
    if (free) equipIds.push(free.id);
    else if (!aptos.length) R('equipo-estado', `No hay ${EQUIP_LABEL[kind]} apto: ${pool.map((q) => `${q.name} ${q.status.toLowerCase()}`).join(', ')}.`);
    else {
      const hs = aptos.flatMap(holders);
      R('equipo-ocupado', `No hay ${EQUIP_LABEL[kind]} libre en ese horario: ${aptos.map((q) => q.name).join(' y ')} ya ${aptos.length > 1 ? 'están asignados' : 'está asignado'} a otra salida.`, hs.map((t) => t.id));
    }
  }
  return { ok: reasons.length === 0, reasons, equipIds };
}

export function suggest(s: State, d: Draft) {
  const all = s.vehicles.map((v) => ({ vehicle: v, ...evaluate(s, d, v.id) }));
  const month = monthKey(d.start);
  const apt = all.filter((x) => x.ok).sort((a, b) => monthKm(s, a.vehicle.id, month) - monthKm(s, b.vehicle.id, month));
  return { all, best: apt[0] };
}

export type UrgentPlan =
  | { mode: 'direct'; vehicleId: string; equipIds: string[] }
  | { mode: 'displace'; vehicleId: string; equipIds: string[]; displaced: Trip[] }
  | { mode: 'none'; reasons: { vehicle: Vehicle; reasons: Reason[] }[] };

/** Urgencias (prioridad 1): primer vehículo apto; si no hay, desplaza lo de menor prioridad que libere uno. */
export function planUrgent(s: State, d: Draft): UrgentPlan {
  const { all, best } = suggest(s, d);
  if (best) return { mode: 'direct', vehicleId: best.vehicle.id, equipIds: best.equipIds };
  const options: { vehicleId: string; equipIds: string[]; displaced: Trip[] }[] = [];
  for (const x of all) {
    const ignore = new Set<string>();
    let ev = evaluate(s, d, x.vehicle.id, { ignore });
    for (let i = 0; i < 6 && !ev.ok; i++) {
      const hard = ev.reasons.filter((r) => !r.tripIds?.length);
      const ids = ev.reasons.flatMap((r) => r.tripIds ?? []);
      if (hard.length || !ids.length) break;
      ids.forEach((id) => ignore.add(id));
      ev = evaluate(s, d, x.vehicle.id, { ignore });
    }
    const displaced = [...ignore].map((id) => s.trips.find((t) => t.id === id)!);
    if (ev.ok && displaced.length && displaced.every((t) => t.priority > d.priority))
      options.push({ vehicleId: x.vehicle.id, equipIds: ev.equipIds, displaced });
  }
  // Se desplaza lo menos importante: gana la opción cuya salida más importante afectada tiene el número de prioridad más alto.
  options.sort((a, b) => Math.min(...b.displaced.map((t) => t.priority)) - Math.min(...a.displaced.map((t) => t.priority)) || a.displaced.length - b.displaced.length);
  if (options[0]) return { mode: 'displace', ...options[0] };
  return { mode: 'none', reasons: all.map((x) => ({ vehicle: x.vehicle, reasons: x.reasons })) };
}

export function charge(kmRun: number, urgent: boolean, start: number, c: Config) {
  const base = Math.max(kmRun * c.pricePerKm, c.minCharge);
  const h = hourOf(start);
  const night = urgent && (h >= c.nightFrom || h < c.nightTo);
  return round(night ? base * (1 + c.nightSurcharge) : base);
}
export function tripCost(v: Vehicle, kmRun: number, hours: number, c: Config) {
  const fuelCost = round((kmRun * v.l100) / 100 * c.fuelPrice);
  const fixedCost = round(v.daily * (hours / 24));
  return { fuelCost, fixedCost, cost: fuelCost + fixedCost };
}
export function freeze(s: State, t: Trip, kmRun: number): Frozen {
  const v = veh(s, t.vehicleId)!;
  const e = est(s, t.estId);
  const c = s.config;
  const tc = tripCost(v, kmRun, spans(t, e, c).totalHours, c);
  return { km: kmRun, charge: charge(kmRun, t.urgent, t.start, c), ...tc, pricePerKm: c.pricePerKm, minCharge: c.minCharge, nightSurcharge: c.nightSurcharge, fuelPrice: c.fuelPrice };
}

export function monthSummary(s: State, month: string) {
  const trips = s.trips.filter((t) => monthKey(t.start) === month);
  const done = trips.filter((t) => t.status === 'Cerrada' && t.frozen);
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const perVehicle = s.vehicles.map((v) => {
    const mine = done.filter((t) => t.vehicleId === v.id);
    const km = mine.reduce((a, t) => a + t.frozen!.km, 0);
    const tripCosts = mine.reduce((a, t) => a + t.frozen!.cost, 0);
    const maint = s.maintLogs.filter((l) => l.vehicleId === v.id && monthKey(l.date) === month).reduce((a, l) => a + l.cost, 0);
    const adj = s.adjustments.filter((a) => a.vehicleId === v.id && a.status === 'aplicado' && s.closures.find((c) => c.id === a.closureId)?.month === month).reduce((a, x) => a + x.amount, 0);
    const reservedDays = new Set(trips.filter((t) => t.vehicleId === v.id && ACTIVE.includes(t.status)).map((t) => dayKey(t.start))).size;
    const total = tripCosts + maint + adj;
    return { v, km, trips: mine.length, tripCosts, maint, adj, total, perKm: km > 0 ? total / km : null, reservedDays, pctDays: reservedDays > 0 ? reservedDays / days : null, charged: mine.reduce((a, t) => a + t.frozen!.charge, 0) };
  });
  const byVet = s.people.filter((p) => p.role === 'vet').map((p) => ({ p, km: done.filter((t) => t.vetId === p.id).reduce((a, t) => a + t.frozen!.km, 0), trips: done.filter((t) => t.vetId === p.id).length }));
  const producers = new Map<string, { trips: number; km: number; charge: number }>();
  for (const t of done) {
    const k = est(s, t.estId).producer;
    const cur = producers.get(k) ?? { trips: 0, km: 0, charge: 0 };
    producers.set(k, { trips: cur.trips + 1, km: cur.km + t.frozen!.km, charge: cur.charge + t.frozen!.charge });
  }
  return {
    month, days, perVehicle, byVet, producers: [...producers].map(([name, x]) => ({ name, ...x })),
    totalKm: perVehicle.reduce((a, x) => a + x.km, 0), totalCharge: perVehicle.reduce((a, x) => a + x.charged, 0),
    totalCost: perVehicle.reduce((a, x) => a + x.total, 0), done: done.length,
    rescheduled: trips.filter((t) => t.status === 'Reprogramada').length, count: trips.length,
  };
}

export function fmtDay(ms: number) {
  const l = loc(ms);
  return `${String(l.getUTCDate()).padStart(2, '0')}/${String(l.getUTCMonth() + 1).padStart(2, '0')}`;
}
export function fmtTime(ms: number) {
  const l = loc(ms);
  return `${String(l.getUTCHours()).padStart(2, '0')}:${String(l.getUTCMinutes()).padStart(2, '0')}`;
}
export const fmtDT = (ms: number) => `${fmtDay(ms)} ${fmtTime(ms)}`;
export const DAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const money = (n: number) => `$ ${Math.round(n).toLocaleString('es-AR')}`;
export const num = (n: number) => n.toLocaleString('es-AR');
export const inputDT = (ms: number) => `${dayKey(ms)}T${fmtTime(ms)}`;

/** Huella simple del contenido de un comando (mismo id + mismos datos = mismo resultado). */
export function hashOf(x: unknown) {
  const str = JSON.stringify(x);
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

export function icsFor(s: State, t: Trip) {
  const e = est(s, t.estId);
  const sp = spans(t, e, s.config);
  const f = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Veterinaria La Rural//Salidas//ES', 'BEGIN:VEVENT', `UID:${t.id}@veterinaria-la-rural`,
    `DTSTAMP:${f(NOW)}`, `DTSTART:${f(sp.trip[0])}`, `DTEND:${f(sp.trip[1])}`, `SUMMARY:${task(s, t.taskId).name} · ${e.name}`,
    `DESCRIPTION:Vehículo: ${veh(s, t.vehicleId)?.name ?? 'sin asignar'}. ${e.km} km desde la veterinaria (${e.road}).`, `LOCATION:${e.name}, ${e.partido}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
export function shareText(s: State, t: Trip) {
  const e = est(s, t.estId);
  const f = t.frozen;
  return `Hola ${e.producer}, te escribe Veterinaria La Rural. ${task(s, t.taskId).name} en ${e.name} (${fmtDay(t.start)}).` +
    (f ? ` Kilómetros recorridos: ${f.km}. Traslado: ${money(f.charge)}.` : ` Salimos ${fmtDay(t.start)} a las ${fmtTime(t.start)}.`) + ' Gracias.';
}
