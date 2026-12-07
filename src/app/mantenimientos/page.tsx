'use client';
import { useState } from 'react';
import { Result, RoleGate, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Card, EmptyState, button, input, label } from '@/components/ui';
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
          <Card key={v.id} title={v.name} tone="earth" action={<span className="font-bold">{num(v.km)} km</span>}>
            <ul className="grid gap-2">
              {s.maintenances.filter((m) => m.vehicleId === v.id).map((m) => {
                const x = maintState(s, m);
                return (
                  <li key={m.id} className="border-2 border-line p-3">
                    <div className="flex flex-wrap items-center gap-3 text-lg"><Badge tone={x.state === 'vencido' ? 'danger' : x.state === 'proximo' ? 'warn' : 'ok'}>{x.state === 'ok' ? 'Al día' : x.state === 'vencido' ? 'Vencido' : 'Próximo'}</Badge>
                      <span className="font-bold">{m.type}</span><span>{x.text}</span>
                      {m.dueKm != null && <span className="text-ink">vence a {num(m.dueKm)} km</span>}
                      {m.dueDate != null && <span className="text-ink">vence el {fmtDay(m.dueDate)}/{new Date(m.dueDate).getUTCFullYear()}</span>}
                      <button className={`${button.secondary} ml-auto`} onClick={() => { setOpen(open === m.id ? null : m.id); setKm(String(v.km)); setCost(''); }}>Registrar hecho</button></div>
                    {open === m.id && (
                      <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); const r = registerMaintenance({ actor: me.id, vehicleId: v.id, mId: m.id, km: Number(km), cost: Number(cost) || 0 }); setOut(r); if (r.ok) setOpen(null); }}>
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
            <ul className="grid gap-2 text-lg">{[...s.maintLogs].reverse().map((l) => <li key={l.id} className="border-b border-line/30 pb-2"><b>{s.vehicles.find((v) => v.id === l.vehicleId)!.name}</b> · {l.type} · {fmtDay(l.date)} · {num(l.km)} km · {money(l.cost)}</li>)}</ul>)}
        </Card>
      </RoleGate>
    </AppPage>
  );
}
