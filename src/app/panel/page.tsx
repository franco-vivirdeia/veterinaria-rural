'use client';
import { useState } from 'react';
import { RoleGate, useFleet } from '@/components/fleet-bits';
import { AppPage, Badge, Card, DataTable, EmptyState, Stat, input, label, tile } from '@/components/ui';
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
      <div className="sm:w-56"><label className={label} htmlFor="mes">Mes</label>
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
            <DataTable
              rows={m.perVehicle}
              rowKey={(x) => x.v.id}
              cols={[
                { head: 'Vehículo', primary: true, cell: (x) => <>{x.v.name}<span className="block text-sm font-normal text-ink/70">{x.trips} salidas</span></> },
                { head: 'Km', right: true, cell: (x) => (x.km ? num(x.km) : '—') },
                { head: 'Costo total', right: true, cell: (x) => (x.km ? money(x.total) : '—') },
                { head: '$ / km', right: true, cell: (x) => (x.perKm != null ? money(x.perKm) : '—') },
                { head: 'Días reservados', right: true, cell: (x) => x.reservedDays || '—' },
              ]}
            />)}
        </Card>
        <Card title="Mantenimientos próximos a vencer" tone="warn">
          {alerts.length === 0 ? <EmptyState title="Nada por vencer" text="Ningún mantenimiento está a menos del 10 % de su vencimiento." /> : (
            <ul className="grid gap-3">{alerts.map((a) => (
              <li key={a.m.id} className={`${tile} flex flex-wrap items-center gap-x-3 gap-y-2 bg-white text-base`}><Badge tone={a.state === 'vencido' ? 'danger' : 'warn'}>{a.state === 'vencido' ? 'Vencido' : 'Próximo'}</Badge>
                <span className="min-w-0 break-words"><b>{veh(s, a.m.vehicleId)!.name}</b> · {a.m.type}: {a.text}</span></li>))}</ul>)}
        </Card>
      </RoleGate>
    </AppPage>
  );
}
