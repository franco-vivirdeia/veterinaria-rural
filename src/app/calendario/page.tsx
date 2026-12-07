'use client';
import { useState } from 'react';
import { TripBadge, tripTitle, useFleet } from '@/components/fleet-bits';
import { AppPage, Badge, Card, EmptyState, button, tile } from '@/components/ui';
import { ACTIVE, DAYS, H, NOW, dayKey, dow, est, fmtDay, fmtTime, mondayOf, maintState, person, task } from '@/lib/fleet/engine';
import type { Vehicle } from '@/lib/fleet/types';

const todayIdx = () => Math.max(0, Math.min(6, Math.floor((NOW - mondayOf(NOW)) / (24 * H))));

export default function Calendario() {
  const s = useFleet();
  const [week, setWeek] = useState(mondayOf(NOW));
  const [sel, setSel] = useState(todayIdx);
  const days = Array.from({ length: 7 }, (_, i) => week + i * 24 * H);
  const rejected = s.commands.filter((c) => c.status === 'rechazado').slice(-6).reverse();
  const loose = s.trips.filter((t) => !t.vehicleId && t.start >= week && t.start < week + 7 * 24 * H);
  const isToday = (d: number) => dayKey(d) === dayKey(NOW);
  const rainOn = (d: number) => s.rains.filter((x) => x.at < d + 24 * H && d < x.at + s.config.rainHours * H);

  // Lo que ocurre con un vehículo en un día: taller, vencimientos y salidas.
  const cellOf = (v: Vehicle, d: number) => {
    const trips = s.trips.filter((t) => t.vehicleId === v.id && ACTIVE.includes(t.status) && dayKey(t.start) === dayKey(d));
    const shop = v.status !== 'Disponible' && (!v.workshopUntil || d < v.workshopUntil) && d + 24 * H > NOW;
    const ms = s.maintenances.filter((m) => m.vehicleId === v.id && m.dueDate != null && dayKey(m.dueDate) === dayKey(d));
    const empty = !shop && ms.length === 0 && trips.length === 0;
    return (
      <div className="grid gap-1.5">
        {shop && <p className="rounded-xl bg-ink/80 px-2.5 py-1.5 text-sm font-medium text-white">{v.status}{v.statusNote ? ` · ${v.statusNote}` : ''}</p>}
        {ms.map((m) => <p key={m.id} className="rounded-xl bg-accent/25 px-2.5 py-1.5 text-sm font-medium">Vence {m.type}</p>)}
        {trips.map((t) => (
          <div key={t.id} className={`rounded-xl px-2.5 py-2 text-sm leading-snug ${t.urgent ? 'bg-danger text-white' : t.status === 'Cerrada' ? 'bg-ink/5' : 'bg-white shadow-soft'}`}>
            <b>{fmtTime(t.start)}</b> {task(s, t.taskId).name.split(' ').slice(0, 2).join(' ')} · {est(s, t.estId).name}
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{t.urgent ? <Badge tone="neutral">{t.status}</Badge> : <TripBadge status={t.status} />}<span className={t.urgent ? 'text-white' : 'text-ink/70'}>P{t.priority}</span></div>
          </div>))}
        {empty && <p className="px-1 py-1 text-sm text-ink/50">Libre</p>}
      </div>
    );
  };

  return (
    <AppPage title="Calendario de flota" description="Camionetas por día. En gris oscuro, lo que no se puede usar. En amarillo, caminos de tierra bloqueados." action={
      <div className="grid grid-cols-3 gap-2 sm:flex"><button className={button.secondary} onClick={() => setWeek(week - 7 * 24 * H)}>← Anterior</button><button className={button.secondary} onClick={() => { setWeek(mondayOf(NOW)); setSel(todayIdx()); }}>Hoy</button><button className={button.secondary} onClick={() => setWeek(week + 7 * 24 * H)}>Siguiente →</button></div>}>
      {/* Celular y tablet: un día por vez, con selector de días */}
      <div className="grid gap-4 xl:hidden">
        <div className="soft-scroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="Días de la semana">
          {days.map((d, i) => (
            <button key={d} role="tab" aria-selected={sel === i} onClick={() => setSel(i)}
              className={`flex min-h-16 min-w-[4.25rem] shrink-0 flex-col items-center justify-center rounded-2xl px-3 text-sm font-medium transition-colors ${sel === i ? 'bg-brand text-white shadow-soft' : 'bg-white text-ink shadow-soft'}`}>
              <span className={`capitalize ${sel === i ? 'text-white/80' : 'text-ink/60'}`}>{DAYS[dow(d)].slice(0, 3)}</span>
              <span className="text-lg font-bold leading-tight">{fmtDay(d).split('/')[0]}</span>
              {isToday(d) && <span className={`text-[0.65rem] ${sel === i ? 'text-white/80' : 'text-earth'}`}>hoy</span>}
            </button>))}
        </div>
        <p className="font-display text-xl font-bold capitalize text-brand">{DAYS[dow(days[sel])]} {fmtDay(days[sel])}{isToday(days[sel]) && ' · hoy'}</p>
        {rainOn(days[sel]).length > 0
          ? <div className="rounded-2xl bg-accent/25 px-4 py-3 text-base font-medium">Tierra bloqueada para 4x2: {rainOn(days[sel]).map((x) => x.partido).join(', ')}</div>
          : <div className="rounded-2xl bg-brand/10 px-4 py-3 text-base text-brand">Caminos transitables</div>}
        <div className="grid gap-3 md:grid-cols-2">
          {s.vehicles.map((v) => (
            <section key={v.id} className="rounded-card bg-white p-4 shadow-soft">
              <p className="flex flex-wrap items-baseline justify-between gap-2 font-display text-lg font-bold text-earth">{v.name}<span className="font-sans text-sm font-normal text-ink/70">{v.traction}</span></p>
              <div className="mt-3">{cellOf(v, days[sel])}</div>
            </section>))}
        </div>
      </div>

      {/* Pantalla ancha: la semana completa */}
      <div className="hidden rounded-card bg-white p-3 shadow-soft xl:block">
        <table className="w-full table-fixed border-separate border-spacing-1.5 text-left">
          <thead>
            <tr>
              <th className="w-36 rounded-xl p-2 text-sm font-medium text-ink/60">Vehículo</th>
              {days.map((d) => <th key={d} className={`rounded-xl p-2 text-sm font-bold capitalize ${isToday(d) ? 'bg-earth text-white' : 'bg-brand/10 text-brand'}`}>{DAYS[dow(d)]} {fmtDay(d)}{isToday(d) && ' · hoy'}</th>)}
            </tr>
            <tr>
              <th className="rounded-xl bg-bone p-2 text-sm font-medium">Caminos</th>
              {days.map((d) => { const r = rainOn(d); return <td key={d} className={`rounded-xl p-2 align-top text-sm ${r.length ? 'bg-accent/25 font-medium' : 'bg-bone text-ink/70'}`}>{r.length ? `Tierra bloqueada para 4x2: ${r.map((x) => x.partido).join(', ')}` : 'Transitables'}</td>; })}
            </tr>
          </thead>
          <tbody>
            {s.vehicles.map((v) => (
              <tr key={v.id}>
                <th className="rounded-xl bg-earth/10 p-2 align-top text-earth">{v.name}<div className="text-sm font-normal text-ink/70">{v.traction}</div></th>
                {days.map((d) => <td key={d} className="h-28 rounded-xl bg-bone/70 p-1.5 align-top">{cellOf(v, d)}</td>)}
              </tr>))}
          </tbody>
        </table>
      </div>

      <Card title="Salidas sin vehículo esta semana" tone="warn">
        {loose.length === 0 ? <EmptyState title="Todas tienen vehículo" /> : (
          <ul className="grid gap-3">{loose.map((t) => (
            <li key={t.id} className={`${tile} bg-white text-base`}><div className="flex flex-wrap items-center gap-x-3 gap-y-2"><TripBadge status={t.status} /><b className="min-w-0 break-words">{tripTitle(s, t)}</b></div>
              <p className="mt-2 text-ink/80">{fmtDay(t.start)} {fmtTime(t.start)} · {person(s, t.vetId)?.name}</p>
              {t.reason && <p className="mt-1">Motivo: {t.reason}</p>}</li>))}</ul>)}
      </Card>
      <Card title="Reservas rechazadas, con el motivo" tone="danger">
        {rejected.length === 0 ? <EmptyState title="Ninguna reserva rechazada" /> : (
          <ul className="grid gap-3 text-base">{rejected.map((c) => <li key={c.id} className={tile}><Badge tone="danger">{c.type}</Badge><p className="mt-2 break-words">{c.message}</p></li>)}</ul>)}
      </Card>
      <p className="text-sm text-ink/75">Mantenimientos con vencimiento próximo se ven en <b>Mantenimientos</b> ({s.maintenances.filter((m) => maintState(s, m).state !== 'ok').length} avisos).</p>
    </AppPage>
  );
}
