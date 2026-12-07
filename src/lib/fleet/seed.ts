// Datos de ejemplo (sintéticos). Reloj fijo: lunes 7/12/2026. Ningún dato sanitario es real.
import { NOW, at, estKm, freeze, hashOf } from './engine';
import type {
  Config, Equipment, Establishment, Maintenance, Person, Road, State, TaskType, Trip, Vehicle,
} from './types';

export const defaultConfig: Config = {
  pricePerKm: 1100, minCharge: 25000, nightSurcharge: 0.3, fuelPrice: 1450, rainHours: 48, warnPct: 10,
  speedAsphalt: 60, speedDirt: 30, nightFrom: 22, nightTo: 6,
};

const people: Person[] = [
  { id: 'adm', name: 'Administración', role: 'admin' },
  { id: 'mos', name: 'Mostrador', role: 'mostrador' },
  { id: 'vet1', name: 'Dr. Martín Ferreyra', role: 'vet' },
  { id: 'vet2', name: 'Dra. Lucía Benítez', role: 'vet' },
  { id: 'vet3', name: 'Dr. Tomás Ibarra', role: 'vet' },
];

const all: Road[] = ['asfalto', 'ripio', 'tierra'];
const vehicles: Vehicle[] = [
  { id: 'cam1', name: 'Camioneta 1', plate: 'AB 123 CD', model: 'Doble cabina', traction: '4x4', km: 142000, l100: 11, daily: 38000, fixedEquip: 'Botiquín de campo, manga portátil', status: 'Disponible', allowedRoads: all },
  { id: 'cam2', name: 'Camioneta 2', plate: 'AC 456 EF', model: 'Doble cabina', traction: '4x4', km: 89900, l100: 10.5, daily: 36000, fixedEquip: 'Botiquín de campo, heladera de vacunas', status: 'Disponible', allowedRoads: all },
  { id: 'cam3', name: 'Camioneta 3', plate: 'AA 789 GH', model: 'Cabina simple con caja cerrada', traction: '4x2', km: 201000, l100: 9.5, daily: 28000, fixedEquip: 'Caja cerrada para instrumental', status: 'En taller', statusNote: 'frenos', workshopUntil: at('2026-12-14T00:00'), allowedRoads: all },
  { id: 'uti', name: 'Utilitario', plate: 'AD 321 IJ', model: 'Utilitario pequeños animales', traction: '4x2', km: 64000, l100: 7, daily: 20000, fixedEquip: 'Jaulas de traslado', status: 'Disponible', allowedRoads: ['asfalto', 'ripio'] },
];

const mt = (id: string, vehicleId: string, type: Maintenance['type'], o: Partial<Maintenance>): Maintenance => ({ id, vehicleId, type, ...o });
const maintenances: Maintenance[] = [
  mt('m1', 'cam1', 'Service', { intervalKm: 10000, dueKm: 150000, intervalDays: 365, dueDate: at('2027-05-10T00:00') }),
  mt('m2', 'cam1', 'Cubiertas', { intervalKm: 20000, dueKm: 160000 }),
  mt('m3', 'cam1', 'Frenos', { intervalKm: 30000, dueKm: 165000 }),
  mt('m4', 'cam1', 'VTV', { intervalDays: 365, dueDate: at('2027-03-15T00:00') }),
  mt('m5', 'cam1', 'Seguro', { intervalDays: 365, dueDate: at('2027-06-30T00:00') }),
  mt('m6', 'cam2', 'Service', { intervalKm: 10000, dueKm: 90000, intervalDays: 365, dueDate: at('2027-04-02T00:00') }),
  mt('m7', 'cam2', 'Cubiertas', { intervalKm: 20000, dueKm: 100000 }),
  mt('m8', 'cam2', 'Frenos', { intervalKm: 30000, dueKm: 110000 }),
  mt('m9', 'cam2', 'VTV', { intervalDays: 365, dueDate: at('2027-02-10T00:00') }),
  mt('m10', 'cam2', 'Seguro', { intervalDays: 365, dueDate: at('2027-08-01T00:00') }),
  mt('m11', 'cam3', 'Service', { intervalKm: 10000, dueKm: 205000, intervalDays: 365, dueDate: at('2027-01-20T00:00') }),
  mt('m12', 'cam3', 'Frenos', { intervalKm: 30000, dueKm: 200500 }),
  mt('m13', 'cam3', 'VTV', { intervalDays: 365, dueDate: at('2027-05-05T00:00') }),
  mt('m14', 'cam3', 'Seguro', { intervalDays: 365, dueDate: at('2027-09-12T00:00') }),
  mt('m15', 'uti', 'Service', { intervalKm: 10000, dueKm: 64300, intervalDays: 365, dueDate: at('2027-03-01T00:00') }),
  mt('m16', 'uti', 'Frenos', { intervalKm: 30000, dueKm: 90000 }),
  mt('m17', 'uti', 'VTV', { intervalDays: 365, dueDate: at('2026-12-20T00:00') }),
  mt('m18', 'uti', 'Seguro', { intervalDays: 365, dueDate: at('2027-07-18T00:00') }),
];

const equipment: Equipment[] = [
  { id: 'eqA', name: 'Ecógrafo A', kind: 'ecografo', status: 'Apto' },
  { id: 'eqB', name: 'Ecógrafo B', kind: 'ecografo', status: 'Apto' },
  { id: 'eqT', name: 'Termo de semen', kind: 'termo', status: 'Apto' },
  { id: 'eqC', name: 'Cepo portátil', kind: 'cepo', status: 'Apto', only4x4: true },
  { id: 'eqS', name: 'Caja de cirugía mayor', kind: 'cirugia', status: 'Apto' },
  { id: 'eqP', name: 'Caja de partos', kind: 'partos', status: 'Apto' },
];

const tasks: TaskType[] = [
  { id: 't1', name: 'Urgencia de parto o cesárea', hours: 3, equip: ['partos', 'cirugia'], priority: 1 },
  { id: 't2', name: 'Cirugía a campo', hours: 4, equip: ['cirugia'], priority: 2 },
  { id: 't3', name: 'Inseminación a tiempo fijo', hours: 5, equip: ['termo', 'ecografo'], priority: 2 },
  { id: 't4', name: 'Ecografía y diagnóstico de gestación', hours: 4, equip: ['ecografo'], priority: 3 },
  { id: 't5', name: 'Revisación de toros con sangrado y raspaje', hours: 4, equip: ['cepo'], priority: 3 },
  { id: 't6', name: 'Visita de plan sanitario y vacunación', hours: 3, equip: [], priority: 4 },
];

const E = (n: number, name: string, partido: string, km: number, road: Road): Establishment => ({ id: `e${n}`, name, partido, km, road, producer: `Productor ${n}` });
const establishments: Establishment[] = [
  E(1, 'Campo 1', '25 de Mayo', 8, 'asfalto'), E(2, 'Estancia del Norte', '25 de Mayo', 22, 'asfalto'),
  E(3, 'La Esperanza', 'Bragado', 38, 'asfalto'), E(4, 'Campo 4', 'Chivilcoy', 55, 'asfalto'),
  E(5, 'Estancia San Jorge', 'Carlos Casares', 95, 'asfalto'),
  E(6, 'Campo 6', '25 de Mayo', 14, 'ripio'), E(7, 'Los Álamos', 'Bragado', 27, 'ripio'),
  E(8, 'Campo 8', 'Chivilcoy', 46, 'ripio'), E(9, 'Estancia La Aurora', '9 de Julio', 70, 'ripio'),
  E(10, 'Campo 10', 'Carlos Casares', 88, 'ripio'),
  E(11, 'El Ombú', '25 de Mayo', 30, 'tierra'), E(12, 'Campo 12', '25 de Mayo', 60, 'tierra'),
  E(13, 'Estancia Santa Rosa', 'Bragado', 45, 'tierra'), E(14, 'Campo 14', '9 de Julio', 75, 'tierra'),
  E(15, 'La Querencia', 'Chivilcoy', 52, 'tierra'),
];

type T = Partial<Trip> & Pick<Trip, 'id' | 'vetId' | 'estId' | 'taskId' | 'start'>;
const mkTrip = (t: T): Trip => {
  const k = tasks.find((x) => x.id === t.taskId)!;
  const eq = (t.equipIds ?? defaultEquip(k.equip));
  return { hours: k.hours, priority: k.priority, urgent: k.id === 't1', vehicleId: null, equipIds: eq, status: 'Confirmada', createdBy: t.vetId, ...t };
};
const defaultEquip = (kinds: TaskType['equip']) => kinds.map((q) => equipment.find((e) => e.kind === q)!.id);

const trips: Trip[] = [];
// Noviembre (mes cerrado) y primeros días de diciembre: una salida por día, rotando vehículos.
const days = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13',
  '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30',
  '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'];
days.forEach((day, i) => {
  const v = vehicles[i % 4];
  let e = establishments[(i * 7) % 15];
  while (!v.allowedRoads.includes(e.road) || (v.traction === '4x2' && e.road === 'tierra')) e = establishments[(establishments.indexOf(e) + 1) % 15];
  let k = tasks[1 + (i % 5)];
  if (k.id === 't5' && v.traction === '4x2') k = tasks[3];
  const km = estKm(e) + (i % 3) * 2;
  trips.push(mkTrip({ id: `S-${String(trips.length + 1).padStart(3, '0')}`, vetId: `vet${(i % 3) + 1}`, estId: e.id, taskId: k.id, start: at(`${day}T0${7 + (i % 2)}:00`), vehicleId: v.id, status: 'Cerrada', realKm: km }));
});
const extraNov: T[] = [
  { id: 'S-026', vetId: 'vet2', estId: 'e2', taskId: 't4', start: at('2026-11-20T14:00'), vehicleId: null, prevVehicleId: 'cam1', equipIds: [], status: 'Reprogramada', reason: 'Desplazada por la urgencia S-027 (prioridad 1): no había otro vehículo apto.' },
  { id: 'S-027', vetId: 'vet1', estId: 'e1', taskId: 't1', start: at('2026-11-20T15:00'), vehicleId: 'cam1', status: 'Cerrada', realKm: 16, equipIds: ['eqP', 'eqS'] },
  { id: 'S-028', vetId: 'vet3', estId: 'e3', taskId: 't1', start: at('2026-11-22T23:00'), vehicleId: 'cam2', status: 'Cerrada', realKm: 78, equipIds: ['eqP', 'eqS'] },
];
extraNov.forEach((t) => trips.push(mkTrip(t)));
const extraDec: T[] = [
  { id: 'S-029', vetId: 'vet1', estId: 'e6', taskId: 't6', start: at('2026-12-07T07:00'), vehicleId: 'cam1', status: 'En curso' },
  { id: 'S-030', vetId: 'vet2', estId: 'e2', taskId: 't4', start: at('2026-12-08T16:00'), vehicleId: 'cam1', equipIds: ['eqB'] },
  { id: 'S-031', vetId: 'vet3', estId: 'e3', taskId: 't6', start: at('2026-12-08T14:00'), vehicleId: 'cam2', priority: 2 },
  { id: 'S-032', vetId: 'vet1', estId: 'e14', taskId: 't5', start: at('2026-12-09T07:00'), status: 'Pedida', equipIds: [] },
  { id: 'S-033', vetId: 'vet2', estId: 'e1', taskId: 't3', start: at('2026-12-09T09:00'), vehicleId: 'cam2', equipIds: ['eqT', 'eqA'] },
  { id: 'S-034', vetId: 'vet3', estId: 'e6', taskId: 't2', start: at('2026-12-10T08:00'), vehicleId: 'cam1' },
  { id: 'S-035', vetId: 'vet2', estId: 'e7', taskId: 't6', start: at('2026-12-10T09:00'), vehicleId: 'uti' },
  { id: 'S-036', vetId: 'vet1', estId: 'e2', taskId: 't6', start: at('2026-12-11T10:00'), vehicleId: null, prevVehicleId: 'cam3', status: 'En revisión', reason: 'Camioneta 3 está En taller (frenos) hasta el 14/12: hay que reasignar.' },
  { id: 'S-037', vetId: 'vet2', estId: 'e10', taskId: 't5', start: at('2026-12-12T07:00'), vehicleId: null, prevVehicleId: 'cam2', status: 'En revisión', equipIds: [], reason: 'Camioneta 2 tiene el service a 100 km y esta salida suma 176.' },
  { id: 'S-038', vetId: 'vet3', estId: 'e8', taskId: 't4', start: at('2026-12-12T08:00'), vehicleId: 'cam1', hours: 6, equipIds: ['eqA'], demandNote: 'El productor pasó de 80 a 220 vacas: la tarea lleva 6 h en vez de 4.' },
  { id: 'S-039', vetId: 'vet1', estId: 'e5', taskId: 't6', start: at('2026-12-14T07:00'), status: 'Pedida', equipIds: [] },
  { id: 'S-040', vetId: 'vet2', estId: 'e15', taskId: 't3', start: at('2026-12-15T07:00'), status: 'Pedida', equipIds: [] },
];
extraDec.forEach((t) => trips.push(mkTrip(t)));

const base: State = {
  rev: 5, config: defaultConfig, vehicles, maintenances, equipment, establishments, tasks, people, trips,
  maintLogs: [
    { id: 'l1', vehicleId: 'uti', type: 'Frenos', date: at('2026-11-05T10:00'), km: 63200, cost: 62000 },
    { id: 'l2', vehicleId: 'cam1', type: 'Service', date: at('2026-11-10T10:00'), km: 140500, cost: 185000 },
    { id: 'l3', vehicleId: 'cam2', type: 'Cubiertas', date: at('2026-11-18T10:00'), km: 88700, cost: 240000 },
  ],
  transfers: [],
  rains: [
    { id: 'r1', partido: 'Bragado', at: at('2026-11-28T15:00'), mm: 15, actor: 'mos' },
    { id: 'r2', partido: '25 de Mayo', at: at('2026-12-06T18:00'), mm: 40, actor: 'mos' },
  ],
  absences: [{ id: 'a1', vetId: 'vet3', from: at('2026-12-10T00:00'), to: at('2026-12-11T00:00'), reason: 'Congreso veterinario (ejemplo)' }],
  closures: [{ id: 'c1', month: '2026-11', closedAt: at('2026-12-01T10:00'), by: 'adm', commandId: 'cmd-005' }],
  adjustments: [{ id: 'aj1', closureId: 'c1', vehicleId: 'cam1', amount: 12000, reason: 'Factura de lubricantes cargada después del cierre.', status: 'pendiente', createdBy: 'mos' }],
  commands: [], events: [],
  proposals: [
    { id: 'P-1', name: 'Plan B · cubrir la ausencia del jueves', baseRev: 5, baseDate: at('2026-12-07T08:30'), baseTripId: 'S-034', reason: 'El Dr. Ibarra no está el 10/12: se adelanta su cirugía al miércoles y se pasa el sanitario al viernes.', createdBy: 'mos', status: 'pendiente',
      changes: [{ tripId: 'S-034', newStart: at('2026-12-09T08:00') }, { tripId: 'S-035', newStart: at('2026-12-11T09:00') }] },
    { id: 'P-2', name: 'Plan A · adelantar la ecografía del martes', baseRev: 4, baseDate: at('2026-12-05T12:00'), baseTripId: 'S-030', reason: 'Liberar la tarde de la Camioneta 1.', createdBy: 'mos', status: 'rechazada',
      decidedBy: 'adm', decisionReason: 'Pisa la ventana de la salida a campo de tierra del martes.', decidedAt: at('2026-12-05T15:00'),
      changes: [{ tripId: 'S-030', newStart: at('2026-12-08T10:00') }] },
  ],
  decisions: [],
};

export function seedState(): State {
  const s: State = JSON.parse(JSON.stringify(base));
  s.trips = s.trips.map((t) => (t.status === 'Cerrada' ? { ...t, frozen: freeze(s, t, t.realKm ?? estKm(s.establishments.find((e) => e.id === t.estId)!)), fuelL: Math.round(((t.realKm ?? 0) * 0.1) * 10) / 10, fuelAmount: 0 } : t));
  const cmd = (n: number, type: string, entity: string, actor: string, at_: string, rev: number | null, status: 'aplicado' | 'rechazado', message: string, payload: unknown) =>
    ({ id: `cmd-00${n}`, type, entity, actor, at: at(at_), expectedRev: rev == null ? null : rev - 1, payload: JSON.stringify(payload), hash: hashOf(payload), status, rev, message });
  s.commands = [
    cmd(1, 'reservar-salida', 'S-028', 'vet3', '2026-11-22T22:40', 1, 'aplicado', 'Urgencia nocturna confirmada en la Camioneta 2.', { id: 'S-028' }),
    cmd(2, 'cargar-lluvia', 'r1', 'mos', '2026-11-28T15:05', 2, 'aplicado', 'Lluvia de 15 mm en Bragado.', { partido: 'Bragado', mm: 15 }),
    cmd(3, 'urgencia-desplazar', 'S-027', 'mos', '2026-11-20T14:50', 3, 'aplicado', 'Urgencia en la Camioneta 1; S-026 pasó a Reprogramada.', { urgent: 'S-027', displaced: 'S-026' }),
    cmd(4, 'cargar-lluvia', 'r2', 'mos', '2026-12-06T18:05', 4, 'aplicado', 'Lluvia de 40 mm en 25 de Mayo.', { partido: '25 de Mayo', mm: 40 }),
    cmd(5, 'cierre-mensual', 'c1', 'adm', '2026-12-01T10:00', 5, 'aplicado', 'Noviembre cerrado: solo lectura.', { month: '2026-11' }),
    cmd(6, 'reservar-salida', 'S-030', 'vet2', '2026-12-06T11:00', 4, 'rechazado', 'Revisión desactualizada: otra persona confirmó antes. No se escribió nada.', { id: 'S-030' }),
  ];
  s.commands[2].at = at('2026-11-20T14:50');
  s.events = [
    { id: 'ev1', commandId: 'cmd-001', entity: 'Salida', entityId: 'S-028', from: 'Pedida', to: 'Confirmada', effect: 'Camioneta 2 + caja de partos y de cirugía reservadas', at: at('2026-11-22T22:40') },
    { id: 'ev2', commandId: 'cmd-002', entity: 'Lluvia', entityId: 'r1', from: '—', to: 'Cargada', effect: 'Caminos de tierra de Bragado intransitables para 4x2 por 48 h', at: at('2026-11-28T15:05') },
    { id: 'ev3', commandId: 'cmd-003', entity: 'Salida', entityId: 'S-026', from: 'Confirmada', to: 'Reprogramada', effect: 'Liberó la Camioneta 1 para la urgencia S-027', reason: 'Urgencia prioridad 1', at: at('2026-11-20T14:50') },
    { id: 'ev4', commandId: 'cmd-004', entity: 'Lluvia', entityId: 'r2', from: '—', to: 'Cargada', effect: 'Caminos de tierra de 25 de Mayo intransitables para 4x2 por 48 h', at: at('2026-12-06T18:05') },
    { id: 'ev5', commandId: 'cmd-005', entity: 'Mes', entityId: '2026-11', from: 'Abierto', to: 'Cerrado', effect: 'Costos y cobros congelados', at: at('2026-12-01T10:00') },
  ];
  return s;
}
export { NOW };
