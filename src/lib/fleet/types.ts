export type Role = 'admin' | 'vet' | 'mostrador';
export type Person = { id: string; name: string; role: Role };
export type Road = 'asfalto' | 'ripio' | 'tierra';
export type VehicleStatus = 'Disponible' | 'En taller' | 'Fuera de servicio';
export type Vehicle = {
  id: string; name: string; plate: string; model: string; traction: '4x2' | '4x4';
  km: number; l100: number; daily: number; fixedEquip: string; status: VehicleStatus;
  allowedRoads: Road[]; workshopUntil?: number; statusNote?: string;
};
export type MaintType = 'Service' | 'Cubiertas' | 'Frenos' | 'VTV' | 'Seguro';
export type Maintenance = {
  id: string; vehicleId: string; type: MaintType;
  intervalKm?: number; dueKm?: number; intervalDays?: number; dueDate?: number;
};
export type MaintLog = { id: string; vehicleId: string; type: MaintType; date: number; km: number; cost: number };
export type EquipKind = 'ecografo' | 'termo' | 'cepo' | 'cirugia' | 'partos';
export type EquipStatus = 'Apto' | 'En revisión' | 'Fuera de servicio';
export type Equipment = { id: string; name: string; kind: EquipKind; status: EquipStatus; only4x4?: boolean; note?: string };
export type Transfer = {
  id: string; equipId: string; fromVehicleId: string | null; toVehicleId: string; at: number;
  status: 'Completado' | 'Fallido'; reason?: string; actor: string; commandId: string;
};
export type Establishment = { id: string; name: string; partido: string; km: number; road: Road; producer: string };
export type TaskType = { id: string; name: string; hours: number; equip: EquipKind[]; priority: number };
export type Rain = { id: string; partido: string; at: number; mm: number; actor: string };
export type Absence = { id: string; vetId: string; from: number; to: number; reason: string };
export type TripStatus = 'Pedida' | 'Confirmada' | 'En curso' | 'Cerrada' | 'Reprogramada' | 'En revisión';
export type Frozen = {
  km: number; charge: number; cost: number; fuelCost: number; fixedCost: number;
  pricePerKm: number; minCharge: number; nightSurcharge: number; fuelPrice: number;
};
export type Trip = {
  id: string; vetId: string; estId: string; taskId: string; start: number; hours: number; priority: number;
  urgent: boolean; vehicleId: string | null; equipIds: string[]; status: TripStatus; reason?: string;
  prevVehicleId?: string | null; realKm?: number; fuelL?: number; fuelAmount?: number; notes?: string;
  demandNote?: string; frozen?: Frozen; createdBy: string; commandId?: string;
};
export type Closure = { id: string; month: string; closedAt: number; by: string; commandId: string };
export type Adjustment = {
  id: string; closureId: string; vehicleId: string; amount: number; reason: string;
  status: 'pendiente' | 'aplicado' | 'rechazado'; createdBy: string;
};
export type Command = {
  id: string; type: string; entity: string; actor: string; at: number; expectedRev: number | null;
  payload: string; hash: string; status: 'aplicado' | 'rechazado'; rev: number | null; message: string;
};
export type DomainEvent = {
  id: string; commandId: string; entity: string; entityId: string; from: string; to: string;
  effect: string; reason?: string; at: number;
};
export type PlanChange = { tripId: string; newStart?: number; newVehicleId?: string | null };
export type Proposal = {
  id: string; name: string; baseRev: number; baseDate: number; baseTripId: string; changes: PlanChange[];
  reason: string; createdBy: string; status: 'pendiente' | 'rechazada' | 'aplicada';
  decidedBy?: string; decisionReason?: string; decidedAt?: number;
};
export type Decision = { id: string; exceptionKey: string; tripId: string; actor: string; reason: string; change: string; at: number };
export type Config = {
  pricePerKm: number; minCharge: number; nightSurcharge: number; fuelPrice: number;
  rainHours: number; warnPct: number; speedAsphalt: number; speedDirt: number;
  nightFrom: number; nightTo: number;
};
export type State = {
  rev: number; config: Config; vehicles: Vehicle[]; maintenances: Maintenance[]; maintLogs: MaintLog[];
  equipment: Equipment[]; transfers: Transfer[]; establishments: Establishment[]; tasks: TaskType[];
  people: Person[]; rains: Rain[]; absences: Absence[]; trips: Trip[]; closures: Closure[];
  adjustments: Adjustment[]; commands: Command[]; events: DomainEvent[]; proposals: Proposal[]; decisions: Decision[];
};
export type Draft = {
  estId: string; taskId: string; start: number; hours: number; equip: EquipKind[]; priority: number; urgent: boolean;
};
export type Reason = { code: string; text: string; tripIds?: string[]; soft?: boolean };
