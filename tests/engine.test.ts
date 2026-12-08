// Motor de reglas con reloj fijo (NOW = 7/12/2026 09:00) y datos sintéticos. No toca la base.
import { describe, expect, it } from 'vitest';
import { at, charge, evaluate, NOW, planUrgent, suggest } from '@/lib/fleet/engine';
import { defaultConfig, seedState } from '@/lib/fleet/seed';
import { equipLocation } from '@/lib/fleet/store';
import type { Draft, State, Trip } from '@/lib/fleet/types';

/** Flota y catálogos del ejemplo, pero sin salidas, lluvias ni traslados: cada prueba arma lo que necesita. */
function base(): State {
  const s = structuredClone(seedState());
  s.trips = []; s.rains = []; s.transfers = []; s.absences = []; s.closures = [];
  return s;
}
const trip = (p: Partial<Trip> & Pick<Trip, 'id' | 'estId' | 'taskId' | 'start' | 'priority'>): Trip => ({
  vetId: 'vet1', hours: 3, urgent: false, vehicleId: null, equipIds: [], status: 'Confirmada', createdBy: 'vet1', ...p,
} as Trip);
const draft = (s: State, o: Partial<Draft> & Pick<Draft, 'estId' | 'taskId' | 'start'>): Draft => {
  const t = s.tasks.find((x) => x.id === o.taskId)!;
  return { hours: t.hours, equip: t.equip, priority: t.priority, urgent: false, ...o };
};

describe('reloj fijo', () => {
  it('NOW es 7/12/2026 09:00 hora Argentina', () => {
    expect(NOW).toBe(Date.parse('2026-12-07T12:00:00Z'));
  });
});

describe('caso de aceptación del briefing', () => {
  // Camioneta 3 en taller, llovió ayer, inseminación en campo de tierra a 60 km con Ecógrafo A.
  const s = base();
  s.rains = [{ id: 'r', partido: '25 de Mayo', at: at('2026-12-06T18:00'), mm: 40, actor: 'mos' }];
  s.equipment.find((q) => q.id === 'eqB')!.status = 'En revisión'; // solo queda el Ecógrafo A
  const d = draft(s, { estId: 'e12', taskId: 't3', start: at('2026-12-09T07:00') });
  const r = suggest(s, d);
  const why = (id: string) => r.all.find((x) => x.vehicle.id === id)!;

  it('el campo es de tierra, a 60 km', () => {
    const e = s.establishments.find((x) => x.id === 'e12')!;
    expect([e.road, e.km]).toEqual(['tierra', 60]);
  });
  it('Camioneta 3 queda afuera: está en taller', () => {
    expect(why('cam3').reasons.map((x) => x.code)).toContain('estado');
  });
  it('Camioneta 2 queda afuera: 120 km pasan su service', () => {
    expect(why('cam2').reasons.map((x) => x.code)).toContain('mant-limite');
  });
  it('el Utilitario queda afuera: no entra a caminos de tierra', () => {
    expect(why('uti').reasons.map((x) => x.code)).toContain('camino');
  });
  it('se elige la Camioneta 1, con el Ecógrafo A', () => {
    expect(r.best?.vehicle.id).toBe('cam1');
    expect(why('cam1').ok).toBe(true);
    expect(why('cam1').equipIds).toContain('eqA');
  });
});

describe('urgencia que desplaza', () => {
  it('una urgencia de parto a 30 km desplaza la ecografía (prioridad 3) y no la inseminación', () => {
    const s = base();
    s.vehicles = s.vehicles.filter((v) => v.id === 'cam1' || v.id === 'cam2');
    s.establishments.push({ id: 'e30', name: 'Campo 30', partido: 'Bragado', km: 30, road: 'asfalto', producer: 'P' });
    const start = at('2026-12-09T08:00');
    s.trips = [
      trip({ id: 'S-901', estId: 'e1', taskId: 't3', start, priority: 2, hours: 5, vehicleId: 'cam1', equipIds: ['eqA', 'eqT'].filter((i) => s.equipment.some((q) => q.id === i)) }),
      trip({ id: 'S-902', estId: 'e1', taskId: 't4', start, priority: 3, hours: 4, vehicleId: 'cam2', equipIds: ['eqB'] }),
    ];
    const d = draft(s, { estId: 'e30', taskId: 't1', start, urgent: true });
    const plan = planUrgent(s, d);
    expect(plan.mode).toBe('displace');
    if (plan.mode !== 'displace') return;
    expect(plan.displaced.map((t) => t.id)).toEqual(['S-902']);
    expect(plan.vehicleId).toBe('cam2');
  });
});

describe('cobro del traslado', () => {
  const c = defaultConfig;
  it('mínimo de $25.000', () => expect(charge(10, false, at('2026-12-09T10:00'), c)).toBe(25_000));
  it('recargo nocturno del 30 % en urgencias de 22 a 6', () => {
    expect(charge(10, true, at('2026-12-09T23:00'), c)).toBe(32_500);
    expect(charge(10, true, at('2026-12-09T05:30'), c)).toBe(32_500);
    expect(charge(10, true, at('2026-12-09T12:00'), c)).toBe(25_000); // de día: sin recargo
    expect(charge(10, false, at('2026-12-09T23:00'), c)).toBe(25_000); // no urgente: sin recargo
  });
  it('salida larga a $1.100 por km', () => expect(charge(120, false, at('2026-12-09T10:00'), c)).toBe(132_000));
});

describe('equipos', () => {
  it('un equipo asignado a una salida no se carga en otra camioneta a la misma hora', () => {
    const s = base();
    s.equipment = s.equipment.filter((q) => q.kind !== 'ecografo' || q.id === 'eqA'); // un solo ecógrafo
    const start = at('2026-12-09T08:00');
    s.trips = [trip({ id: 'S-903', estId: 'e1', taskId: 't4', start, priority: 3, vehicleId: 'cam1', equipIds: ['eqA'] })];
    const ev = evaluate(s, draft(s, { estId: 'e2', taskId: 't4', start }), 'cam2');
    expect(ev.ok).toBe(false);
    expect(ev.reasons.map((x) => x.code)).toContain('equipo-ocupado');
  });
  it('un traslado fallido deja el equipo donde estaba', () => {
    const s = base();
    const tr = (id: string, to: string, status: 'Completado' | 'Fallido', t: string) =>
      ({ id, equipId: 'eqA', fromVehicleId: null, toVehicleId: to, at: at(t), status, actor: 'x', commandId: id });
    s.transfers = [tr('t1', 'cam1', 'Completado', '2026-12-01T08:00')];
    expect(equipLocation(s, 'eqA')).toBe('cam1');
    s.transfers.push(tr('t2', 'cam2', 'Fallido', '2026-12-05T08:00'));
    expect(equipLocation(s, 'eqA')).toBe('cam1');
  });
});
