'use client';
import { useState } from 'react';
import { TripBadge, tripTitle, useFleet } from '@/components/fleet-bits';
import { AppPage, Badge, Card, EmptyState, button } from '@/components/ui';
import { ACTIVE, DAYS, H, NOW, dayKey, dow, est, fmtDay, fmtTime, mondayOf, maintState, person, task } from '@/lib/fleet/engine';

export default function Calendario() {
  const s = useFleet();
  const [week, setWeek] = useState(mondayOf(NOW));
  const days = Array.from({ length: 7 }, (_, i) => week + i * 24 * H);
  const rejected = s.commands.filter((c) => c.status === 'rechazado').slice(-6).reverse();
  const loose = s.trips.filter((t) => !t.vehicleId && t.start >= week && t.start < week + 7 * 24 * H);
  return (
    <AppPage title="Calendario de flota" description="Camionetas en filas, días en columnas. En gris, lo que no se puede usar. En amarillo, caminos de tierra bloqueados." action={
      <div className="flex gap-2"><button className={button.secondary} onClick={() => setWeek(week - 7 * 24 * H)}>← Semana anterior</button><button className={button.secondary} onClick={() => setWeek(mondayOf(NOW))}>Hoy</button><button className={button.secondary} onClick={() => setWeek(week + 7 * 24 * H)}>Semana siguiente →</button></div>}>
      <div className="overflow-x-auto border-2 border-line bg-white">
        <table className="w-full min-w-[980px] table-fixed border-collapse text-left">
          <thead><tr className="bg-brand text-white">
            <th className="w-36 border-2 border-line p-2">Vehículo</th>
            {days.map((d) => <th key={d} className={`border-2 border-line p-2 ${dayKey(d) === dayKey(NOW) ? 'bg-earth' : ''}`}>{DAYS[dow(d)]} {fmtDay(d)}{dayKey(d) === dayKey(NOW) && ' · hoy'}</th>)}
          </tr>
          <tr><th className="border-2 border-line bg-bone p-2 text-sm">Caminos</th>
            {days.map((d) => { const r = s.rains.filter((x) => x.at < d + 24 * H && d < x.at + s.config.rainHours * H); return <td key={d} className={`border-2 border-line p-2 text-sm ${r.length ? 'bg-accent font-bold' : 'bg-bone'}`}>{r.length ? `Tierra bloqueada para 4x2: ${r.map((x) => x.partido).join(', ')}` : 'Transitables'}</td>; })}</tr></thead>
          <tbody>
            {s.vehicles.map((v) => (
              <tr key={v.id}>
                <th className="border-2 border-line bg-earth p-2 align-top text-white">{v.name}<div className="text-sm font-normal">{v.traction}</div></th>
                {days.map((d) => {
                  const trips = s.trips.filter((t) => t.vehicleId === v.id && ACTIVE.includes(t.status) && dayKey(t.start) === dayKey(d));
                  const shop = v.status !== 'Disponible' && (!v.workshopUntil || d < v.workshopUntil) && d + 24 * H > NOW;
                  const ms = s.maintenances.filter((m) => m.vehicleId === v.id && m.dueDate != null && dayKey(m.dueDate) === dayKey(d));
                  return (
                    <td key={d} className={`h-28 border-2 border-line p-1 align-top text-sm ${shop ? 'bg-line/25' : ''}`}>
                      {shop && <p className="mb-1 bg-line p-1 font-bold text-white">{v.status}{v.statusNote ? ` · ${v.statusNote}` : ''}</p>}
                      {ms.map((m) => <p key={m.id} className="mb-1 bg-line/30 p-1 font-bold">Vence {m.type}</p>)}
                      {trips.map((t) => (
                        <div key={t.id} className={`mb-1 border-2 border-line p-1 ${t.urgent ? 'bg-danger text-white' : t.status === 'Cerrada' ? 'bg-bone' : 'bg-white'}`}>
                          <b>{fmtTime(t.start)}</b> {task(s, t.taskId).name.split(' ').slice(0, 2).join(' ')} · {est(s, t.estId).name}<div className="mt-1"><TripBadge status={t.status} /> P{t.priority}</div>
                        </div>))}
                    </td>);
                })}
              </tr>))}
          </tbody>
        </table>
      </div>
      <Card title="Salidas sin vehículo esta semana" tone="warn">
        {loose.length === 0 ? <EmptyState title="Todas tienen vehículo" /> : (
          <ul className="grid gap-3">{loose.map((t) => (
            <li key={t.id} className="border-2 border-line p-3 text-lg"><div className="flex flex-wrap items-center gap-3"><TripBadge status={t.status} /><b>{tripTitle(s, t)}</b> · {fmtDay(t.start)} {fmtTime(t.start)} · {person(s, t.vetId)?.name}</div>
              {t.reason && <p className="mt-1">Motivo: {t.reason}</p>}</li>))}</ul>)}
      </Card>
      <Card title="Reservas rechazadas, con el motivo" tone="danger">
        {rejected.length === 0 ? <EmptyState title="Ninguna reserva rechazada" /> : (
          <ul className="grid gap-2 text-lg">{rejected.map((c) => <li key={c.id} className="border-b border-line/30 pb-2"><Badge tone="danger">{c.type}</Badge> {c.message}</li>)}</ul>)}
      </Card>
      <p className="text-base">Mantenimientos con vencimiento próximo se ven en <b>/mantenimientos</b> ({s.maintenances.filter((m) => maintState(s, m).state !== 'ok').length} avisos).</p>
    </AppPage>
  );
}
