'use client';
import { useState } from 'react';
import { Result, RoleGate, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Card, EmptyState, button, input, label, tile } from '@/components/ui';
import { fmtDay, maintState, money, num } from '@/lib/fleet/engine';
import { registerMaintenance, type Out } from '@/lib/fleet/store';

export default function Mantenimientos() {
  const s = useFleet();
  const me = useMe();
  const [out, setOut] = useState<Out | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [km, setKm] = useState('');
  const [cost, setCost] = useState('');
  return (
    <AppPage title="Mantenimientos" description={`Plan por vehículo. Avisamos cuando falta menos del ${s.config.warnPct} % para el vencimiento.`}>
      <RoleGate roles={['admin']} what="Mantenimientos">
        <Result out={out} />
        {s.vehicles.map((v) => (
          <Card key={v.id} title={v.name} tone="earth" action={<span className="rounded-xl bg-earth/10 px-3 py-1 text-sm font-medium text-earth">{num(v.km)} km</span>}>
            <ul className="grid gap-3">
              {s.maintenances.filter((m) => m.vehicleId === v.id).map((m) => {
                const x = maintState(s, m);
                return (
                  <li key={m.id} className="rounded-2xl bg-bone/70 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 text-base leading-7">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><Badge tone={x.state === 'vencido' ? 'danger' : x.state === 'proximo' ? 'warn' : 'ok'}>{x.state === 'ok' ? 'Al día' : x.state === 'vencido' ? 'Vencido' : 'Próximo'}</Badge>
                          <span className="font-bold text-brand">{m.type}</span></div>
                        <p className="mt-1.5 break-words">{x.text}
                          {m.dueKm != null && <span className="text-ink/70"> · vence a {num(m.dueKm)} km</span>}
                          {m.dueDate != null && <span className="text-ink/70"> · vence el {fmtDay(m.dueDate)}/{new Date(m.dueDate).getUTCFullYear()}</span>}</p>
                      </div>
                      <button className={`${button.secondary} sm:shrink-0`} onClick={() => { setOpen(open === m.id ? null : m.id); setKm(String(v.km)); setCost(''); }}>Registrar hecho</button></div>
                    {open === m.id && (
                      <form className="mt-4 grid gap-3 rounded-2xl bg-white p-4 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void registerMaintenance({ actor: me.id, vehicleId: v.id, mId: m.id, km: Number(km), cost: Number(cost) || 0 }).then((r) => { setOut(r); if (r.ok) setOpen(null); }); }}>
                        <div><label className={label} htmlFor={`k${m.id}`}>Kilómetros al hacerlo</label><input id={`k${m.id}`} className={input} inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} /></div>
                        <div><label className={label} htmlFor={`c${m.id}`}>Costo ($)</label><input id={`c${m.id}`} className={input} inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} /></div>
                        <div className="flex items-end"><button className={`${button.primary} w-full`}>Guardar</button></div>
                      </form>)}
                  </li>);
              })}
            </ul>
          </Card>))}
        <Card title="Mantenimientos hechos" tone="plain">
          {s.maintLogs.length === 0 ? <EmptyState title="Todavía no hay registros" /> : (
            <ul className="grid gap-3 text-base">{[...s.maintLogs].reverse().map((l) => <li key={l.id} className={tile}><b className="text-brand">{s.vehicles.find((v) => v.id === l.vehicleId)!.name}</b> · {l.type}<span className="mt-1 block text-ink/75">{fmtDay(l.date)} · {num(l.km)} km · {money(l.cost)}</span></li>)}</ul>)}
        </Card>
      </RoleGate>
    </AppPage>
  );
}
