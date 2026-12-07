'use client';
// Lectura y escritura de la flota en la base. Convierte entre filas (snake_case) y el estado de la app.
import { at, dayKey } from './engine';
import { sb } from './supabase';
import type { Person, State } from './types';

const ms = (v: string | null | undefined) => (v ? Date.parse(v) : undefined);
const iso = (n: number | undefined) => (n == null ? null : new Date(n).toISOString());
const dateOnly = (v: string | null | undefined) => (v ? at(`${v}T00:00`) : undefined);
const num = (v: unknown) => (v == null ? undefined : Number(v));
type Row = Record<string, any>;

export const emptyState = (): State => ({
  rev: 0,
  config: { pricePerKm: 0, minCharge: 0, nightSurcharge: 0, fuelPrice: 0, rainHours: 48, warnPct: 10, speedAsphalt: 60, speedDirt: 30, nightFrom: 22, nightTo: 6 },
  vehicles: [], maintenances: [], maintLogs: [], equipment: [], transfers: [], establishments: [], tasks: [], people: [],
  rains: [], absences: [], trips: [], closures: [], adjustments: [], commands: [], events: [], proposals: [], decisions: [],
});

/** ¿La base ya tiene las columnas extra de la etapa 3 (importe de combustible y nota de demanda)? */
let extraCols = true;

async function all(table: string, q?: (b: any) => any): Promise<Row[]> {
  const base = sb()!.from(table).select('*');
  const { data, error } = await (q ? q(base) : base);
  if (error) throw new Error(`${table}: ${error.message}`);
  return data ?? [];
}

export async function loadAll(): Promise<State> {
  const c = sb()!;
  const probe = await c.from('trips').select('fuel_amount,demand_note').limit(1);
  extraCols = !probe.error;
  const [profiles, cfg, vehicles, costs, maint, logs, equip, ests, tasks, rains, abs, trips, billing, transfers, closures, adj, cmds, evs, props, decs] =
    await Promise.all([
      all('profiles'), all('config'), all('vehicles'), all('vehicle_costs'), all('maintenances'), all('maintenance_logs'),
      all('equipment'), all('establishments'), all('task_types'), all('rains'), all('absences'),
      all('trips', (b) => b.order('start_at').limit(5000)), all('trip_billing'), all('equipment_transfers'), all('closures'),
      all('adjustments'), all('commands', (b) => b.order('at', { ascending: false }).limit(300)),
      all('domain_events', (b) => b.order('at', { ascending: false }).limit(500)), all('proposals'), all('decisions'),
    ]);
  const daily = new Map(costs.map((r) => [r.vehicle_id, Number(r.daily)]));
  const bill = new Map(billing.map((r) => [r.trip_id, r]));
  const k = cfg[0] ?? {};
  const s = emptyState();
  s.people = profiles.map((p) => ({ id: p.id, name: p.full_name, role: p.role }));
  s.rev = Number(k.rev ?? 0);
  s.config = {
    pricePerKm: Number(k.price_per_km), minCharge: Number(k.min_charge), nightSurcharge: Number(k.night_surcharge), fuelPrice: Number(k.fuel_price),
    rainHours: Number(k.rain_hours), warnPct: Number(k.warn_pct), speedAsphalt: Number(k.speed_asphalt), speedDirt: Number(k.speed_dirt),
    nightFrom: Number(k.night_from), nightTo: Number(k.night_to),
  };
  s.vehicles = vehicles.map((v) => ({
    id: v.id, name: v.name, plate: v.plate, model: v.model, traction: v.traction, km: Number(v.km), l100: Number(v.l100),
    daily: daily.get(v.id) ?? 0, fixedEquip: v.fixed_equip, status: v.status, allowedRoads: v.allowed_roads,
    workshopUntil: ms(v.workshop_until), statusNote: v.status_note ?? undefined,
  }));
  s.maintenances = maint.map((m) => ({
    id: m.id, vehicleId: m.vehicle_id, type: m.type, intervalKm: num(m.interval_km), dueKm: num(m.due_km),
    intervalDays: num(m.interval_days), dueDate: dateOnly(m.due_date),
  }));
  s.maintLogs = logs.map((l) => ({ id: l.id, vehicleId: l.vehicle_id, type: l.type, date: dateOnly(l.done_at)!, km: Number(l.km), cost: Number(l.cost) }));
  s.equipment = equip.map((q) => ({ id: q.id, name: q.name, kind: q.kind, status: q.status, only4x4: q.only_4x4 || undefined, note: q.note ?? undefined }));
  s.establishments = ests.map((e) => ({ id: e.id, name: e.name, partido: e.partido, km: Number(e.km), road: e.road, producer: e.producer }));
  s.tasks = tasks.map((t) => ({ id: t.id, name: t.name, hours: Number(t.hours), equip: t.equip, priority: t.priority }));
  s.rains = rains.map((r) => ({ id: r.id, partido: r.partido, at: ms(r.at)!, mm: Number(r.mm), actor: r.actor ?? '' }));
  s.absences = abs.map((a) => ({ id: a.id, vetId: a.vet_id, from: ms(a.from_at)!, to: ms(a.to_at)!, reason: a.reason }));
  s.trips = trips.map((t) => {
    const b = bill.get(t.id);
    return {
      id: t.id, vetId: t.vet_id, estId: t.est_id, taskId: t.task_id, start: ms(t.start_at)!, hours: Number(t.hours), priority: t.priority,
      urgent: t.urgent, vehicleId: t.vehicle_id, equipIds: t.equip_ids ?? [], status: t.status, reason: t.reason ?? undefined,
      prevVehicleId: t.prev_vehicle_id ?? undefined, realKm: num(t.real_km), fuelL: num(t.fuel_l), fuelAmount: num(t.fuel_amount),
      notes: t.notes ?? undefined, demandNote: t.demand_note ?? undefined, createdBy: t.created_by ?? '', commandId: t.command_id ?? undefined,
      frozen: b ? { km: Number(b.km), charge: Number(b.charge), cost: Number(b.cost), fuelCost: Number(b.fuel_cost), fixedCost: Number(b.fixed_cost),
        pricePerKm: Number(b.price_per_km), minCharge: Number(b.min_charge), nightSurcharge: Number(b.night_surcharge), fuelPrice: Number(b.fuel_price) } : undefined,
    };
  });
  s.transfers = transfers.map((t) => ({ id: t.id, equipId: t.equip_id, fromVehicleId: t.from_vehicle_id, toVehicleId: t.to_vehicle_id, at: ms(t.at)!, status: t.status, reason: t.reason ?? undefined, actor: t.actor ?? '', commandId: t.command_id ?? '' }));
  s.closures = closures.map((c) => ({ id: c.id, month: c.month, closedAt: ms(c.closed_at)!, by: c.by ?? '', commandId: c.command_id ?? '' }));
  s.adjustments = adj.map((a) => ({ id: a.id, closureId: a.closure_id, vehicleId: a.vehicle_id, amount: Number(a.amount), reason: a.reason, status: a.status, createdBy: a.created_by ?? '' }));
  s.commands = cmds.reverse().map((c) => ({ id: c.id, type: c.type, entity: c.entity, actor: c.actor ?? '', at: ms(c.at)!, expectedRev: num(c.expected_rev) ?? null, payload: typeof c.payload === 'string' ? c.payload : JSON.stringify(c.payload), hash: c.hash ?? '', status: c.status, rev: num(c.rev) ?? null, message: c.message ?? '' }));
  s.events = evs.reverse().map((e) => ({ id: e.id, commandId: e.command_id ?? '', entity: e.entity, entityId: e.entity_id, from: e.from_state ?? '', to: e.to_state ?? '', effect: e.effect ?? '', reason: e.reason ?? undefined, at: ms(e.at)! }));
  s.proposals = props.map((p) => ({ id: p.id, name: p.name, baseRev: Number(p.base_rev), baseDate: ms(p.base_date) ?? 0, baseTripId: p.base_trip_id ?? '', changes: p.changes ?? [], reason: p.reason ?? '', createdBy: p.created_by ?? '', status: p.status, decidedBy: p.decided_by ?? undefined, decisionReason: p.decision_reason ?? undefined, decidedAt: ms(p.decided_at) }));
  s.decisions = decs.map((d) => ({ id: d.id, exceptionKey: d.exception_key, tripId: d.trip_id ?? '', actor: d.actor ?? '', reason: d.reason, change: d.change ?? '', at: ms(d.at)! }));
  return s;
}

// ---------- Escritura ----------
type Spec = { key: keyof State; table: string; row: (r: any) => Row | null; adminOnly?: boolean; pk?: string };
const uuid = (v: string) => (v ? v : null);
const specs: Spec[][] = [
  [{ key: 'vehicles', table: 'vehicles', row: (v) => ({ id: v.id, name: v.name, plate: v.plate, model: v.model, traction: v.traction, km: v.km, l100: v.l100, fixed_equip: v.fixedEquip, status: v.status, allowed_roads: v.allowedRoads, workshop_until: iso(v.workshopUntil), status_note: v.statusNote ?? null }) }],
  [
    { key: 'vehicles', table: 'vehicle_costs', adminOnly: true, pk: 'vehicle_id', row: (v) => ({ vehicle_id: v.id, daily: v.daily }) },
    { key: 'maintenances', table: 'maintenances', row: (m) => ({ id: m.id, vehicle_id: m.vehicleId, type: m.type, interval_km: m.intervalKm ?? null, due_km: m.dueKm ?? null, interval_days: m.intervalDays ?? null, due_date: m.dueDate ? dayKey(m.dueDate) : null }) },
    { key: 'maintLogs', table: 'maintenance_logs', row: (l) => ({ id: l.id, vehicle_id: l.vehicleId, type: l.type, done_at: dayKey(l.date), km: l.km, cost: l.cost }) },
    { key: 'equipment', table: 'equipment', row: (q) => ({ id: q.id, name: q.name, kind: q.kind, status: q.status, only_4x4: !!q.only4x4, note: q.note ?? null }) },
    { key: 'establishments', table: 'establishments', row: (e) => ({ id: e.id, name: e.name, partido: e.partido, km: e.km, road: e.road, producer: e.producer }) },
    { key: 'rains', table: 'rains', row: (r) => ({ id: r.id, partido: r.partido, at: iso(r.at), mm: r.mm, actor: uuid(r.actor) }) },
    { key: 'absences', table: 'absences', row: (a) => ({ id: a.id, vet_id: a.vetId, from_at: iso(a.from), to_at: iso(a.to), reason: a.reason }) },
  ],
  [{ key: 'trips', table: 'trips', row: (t) => ({
    id: t.id, vet_id: t.vetId, est_id: t.estId, task_id: t.taskId, start_at: iso(t.start), hours: t.hours, priority: t.priority, urgent: t.urgent,
    vehicle_id: t.vehicleId, equip_ids: t.equipIds, status: t.status, reason: t.reason ?? null, prev_vehicle_id: t.prevVehicleId ?? null,
    real_km: t.realKm ?? null, fuel_l: t.fuelL ?? null, notes: t.notes ?? null, created_by: uuid(t.createdBy), command_id: t.commandId ?? null,
    ...(extraCols ? { fuel_amount: t.fuelAmount ?? null, demand_note: t.demandNote ?? null } : {}),
  }) }],
  [
    { key: 'trips', table: 'trip_billing', pk: 'trip_id', row: (t) => (t.frozen ? { trip_id: t.id, km: t.frozen.km, charge: t.frozen.charge, cost: t.frozen.cost, fuel_cost: t.frozen.fuelCost, fixed_cost: t.frozen.fixedCost, price_per_km: t.frozen.pricePerKm, min_charge: t.frozen.minCharge, night_surcharge: t.frozen.nightSurcharge, fuel_price: t.frozen.fuelPrice } : null) },
    { key: 'transfers', table: 'equipment_transfers', row: (t) => ({ id: t.id, equip_id: t.equipId, from_vehicle_id: t.fromVehicleId, to_vehicle_id: t.toVehicleId, at: iso(t.at), status: t.status, reason: t.reason ?? null, actor: uuid(t.actor), command_id: t.commandId || null }) },
    { key: 'closures', table: 'closures', row: (c) => ({ id: c.id, month: c.month, closed_at: iso(c.closedAt), by: uuid(c.by), command_id: c.commandId || null }) },
    { key: 'proposals', table: 'proposals', row: (p) => ({ id: p.id, name: p.name, base_rev: p.baseRev, base_date: iso(p.baseDate), base_trip_id: p.baseTripId || null, changes: p.changes, reason: p.reason, created_by: uuid(p.createdBy), status: p.status, decided_by: uuid(p.decidedBy ?? ''), decision_reason: p.decisionReason ?? null, decided_at: iso(p.decidedAt) }) },
    { key: 'decisions', table: 'decisions', row: (d) => ({ id: d.id, exception_key: d.exceptionKey, trip_id: d.tripId || null, actor: uuid(d.actor), reason: d.reason, change: d.change, at: iso(d.at) }) },
  ],
  [{ key: 'adjustments', table: 'adjustments', row: (a) => ({ id: a.id, closure_id: a.closureId, vehicle_id: a.vehicleId, amount: a.amount, reason: a.reason, status: a.status, created_by: uuid(a.createdBy) }) }],
  [{ key: 'commands', table: 'commands', row: (c) => ({ id: c.id, type: c.type, entity: c.entity, actor: uuid(c.actor), at: iso(c.at), expected_rev: c.expectedRev, payload: safeJson(c.payload), hash: c.hash, status: c.status, rev: c.rev, message: c.message }) }],
  [{ key: 'events', table: 'domain_events', row: (e) => ({ id: e.id, command_id: e.commandId || null, entity: e.entity, entity_id: e.entityId, from_state: e.from, to_state: e.to, effect: e.effect, reason: e.reason ?? null, at: iso(e.at) }) }],
];
function safeJson(s: string) { try { return JSON.parse(s); } catch { return { raw: s }; } }

/** Escribe en la base lo que cambió entre `prev` y `next`. Devuelve un mensaje si algo no se pudo guardar. */
export async function persist(prev: State, next: State, actor: Person): Promise<string | null> {
  const c = sb();
  if (!c) return 'Sin conexión con la base de datos.';
  const errors: string[] = [];
  for (const stage of specs) {
    await Promise.all(stage.map(async (sp) => {
      if (sp.adminOnly && actor.role !== 'admin') return;
      const before = new Map((prev[sp.key] as any[]).map((r) => [r.id, JSON.stringify(r)]));
      const list = next[sp.key] as any[];
      const isNew = (r: any) => !before.has(r.id);
      const changedRows = list.filter((r) => isNew(r) || before.get(r.id) !== JSON.stringify(r));
      const pk = sp.pk ?? 'id';
      const inserts: Row[] = [];
      const updates: Row[] = [];
      for (const r of changedRows) {
        const row = sp.row(r);
        if (!row) continue;
        const exists = before.has(r.id) && !(sp.table === 'trip_billing' && !JSON.parse(before.get(r.id)!).frozen);
        (exists ? updates : inserts).push(row);
      }
      if (inserts.length) {
        const { error } = await c.from(sp.table).insert(inserts);
        if (error) errors.push(`${sp.table}: ${error.message}`);
      }
      await Promise.all(updates.map(async (row) => {
        const { error } = await c.from(sp.table).update(row).eq(pk, row[pk]);
        // Un veterinario no puede tocar salidas ajenas (p. ej. las que se revalidan): se ignora ese caso.
        if (error && !(sp.table === 'trips' && actor.role === 'vet' && row.vet_id !== actor.id)) errors.push(`${sp.table}: ${error.message}`);
      }));
    }));
    if (errors.length) break;
  }
  if (!errors.length && next.config !== prev.config && actor.role === 'admin') {
    const k = next.config;
    const { error } = await c.from('config').update({ price_per_km: k.pricePerKm, min_charge: k.minCharge, night_surcharge: k.nightSurcharge, fuel_price: k.fuelPrice, rain_hours: k.rainHours, warn_pct: k.warnPct, speed_asphalt: k.speedAsphalt, speed_dirt: k.speedDirt, night_from: k.nightFrom, night_to: k.nightTo }).eq('id', 1);
    if (error) errors.push(`config: ${error.message}`);
  }
  if (!errors.length && next.rev !== prev.rev) await c.rpc('bump_rev'); // best-effort: needs supabase/etapa3.sql
  return errors.length ? errors[0] : null;
}
