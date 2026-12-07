'use client';
import { useState } from 'react';
import { RoleGate, useFleet } from '@/components/fleet-bits';
import { AppPage, Badge, Card, EmptyState, Stat, input, label } from '@/components/ui';
import { maintState, monthSummary, money, num, veh } from '@/lib/fleet/engine';

const MONTHS = [['2026-12', 'Diciembre 2026'], ['2026-11', 'Noviembre 2026']];

export default function Panel() {
  const s = useFleet();
  const [month, setMonth] = useState('2026-12');
  const m = monthSummary(s, month);
  const withDays = m.perVehicle.filter((x) => x.pctDays != null);
  const pct = withDays.length ? withDays.reduce((a, x) => a + x.pctDays!, 0) / withDays.length : null;
  const alerts = s.maintenances.map((x) => maintState(s, x)).filter((x) => x.state !== 'ok').sort((a, b) => (a.state === 'vencido' ? -1 : 1) - (b.state === 'vencido' ? -1 : 1));
  const closed = s.closures.some((c) => c.month === month);
  return (
    <AppPage title="Panel del mes" description="Kilómetros, costos y facturación de traslados. Solo cuentan las salidas cerradas." action={
      <div><label className={label} htmlFor="mes">Mes</label>
        <select id="mes" className={input} value={month} onChange={(e) => setMonth(e.target.value)}>{MONTHS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>}>
      <RoleGate roles={['admin']} what="El panel con costos">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Stat label="Kilómetros del mes" value={m.totalKm ? num(m.totalKm) : '—'} hint={m.totalKm ? `${m.done} salidas cerradas` : 'Sin salidas cerradas'} tone="earth" />
          <Stat label="Días reservados (promedio de la flota)" value={pct != null ? `${Math.round(pct * 100)} %` : '—'} hint="Días con al menos una salida / días del mes" tone="earth" />
          <Stat label="Costo por kilómetro" value={m.totalKm ? money(m.totalCost / m.totalKm) : '—'} hint="Incluye mantenimientos del mes" />
          <Stat label="Facturación por traslados" value={m.totalCharge ? money(m.totalCharge) : '—'} hint="$ 1.100 por km, mínimo $ 25.000" tone="ok" />
          <Stat label="Salidas reprogramadas" value={num(m.rescheduled)} hint={`de ${m.count} salidas del mes`} tone={m.rescheduled ? 'danger' : 'neutral'} />
          <Stat label="Estado del mes" value={closed ? 'Cerrado' : 'Abierto'} hint={closed ? 'Solo lectura' : 'Todavía se puede cargar'} tone={closed ? 'neutral' : 'ok'} />
        </div>
        <Card title="Por vehículo" tone="earth">
          {m.totalKm === 0 ? <EmptyState title="Sin datos en este mes" text="Cuando se cierren salidas, acá aparecen los kilómetros y costos." /> : (
            <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-lg">
              <thead><tr className="border-b-2 border-line"><th className="py-2">Vehículo</th><th>Km</th><th className="hidden sm:table-cell">Costo total</th><th>$ / km</th><th className="hidden md:table-cell">Días reservados</th></tr></thead>
              <tbody>{m.perVehicle.map((x) => (
                <tr key={x.v.id} className="border-b border-line/30"><td className="py-3 font-bold">{x.v.name}<div className="text-base font-normal text-ink">{x.trips} salidas</div></td>
                  <td>{x.km ? num(x.km) : '—'}</td><td className="hidden sm:table-cell">{x.km ? money(x.total) : '—'}</td>
                  <td>{x.perKm != null ? money(x.perKm) : '—'}</td><td className="hidden md:table-cell">{x.reservedDays || '—'}</td></tr>))}</tbody>
            </table></div>)}
        </Card>
        <Card title="Mantenimientos próximos a vencer" tone="warn">
          {alerts.length === 0 ? <EmptyState title="Nada por vencer" text="Ningún mantenimiento está a menos del 10 % de su vencimiento." /> : (
            <ul className="grid gap-2">{alerts.map((a) => (
              <li key={a.m.id} className="flex flex-wrap items-center gap-3 border-2 border-line p-3 text-lg"><Badge tone={a.state === 'vencido' ? 'danger' : 'warn'}>{a.state === 'vencido' ? 'Vencido' : 'Próximo'}</Badge>
                <span className="font-bold">{veh(s, a.m.vehicleId)!.name}</span> {a.m.type}: {a.text}</li>))}</ul>)}
        </Card>
      </RoleGate>
    </AppPage>
  );
}
