'use client';
import { useState } from 'react';
import { Result, RoleGate, TripBadge, tripMeta, tripTitle, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Card, EmptyState, button, input, label } from '@/components/ui';
import { est, fmtDT, person, veh } from '@/lib/fleet/engine';
import { exceptions, resolveException, type Exc, type Out } from '@/lib/fleet/store';

export default function Excepciones() {
  const s = useFleet();
  const me = useMe();
  const [out, setOut] = useState<Out | null>(null);
  const [reason, setReason] = useState<Record<string, string>>({});
  const list = exceptions(s);
  const go = (ex: Exc, action: 'vehiculo' | 'veterinario' | 'mantener' | 'reprogramar', target?: string) =>
    setOut(resolveException({ actor: me.id, ex, action, target, reason: reason[ex.key] ?? '' }));
  return (
    <AppPage title="Revisión de excepciones" description="Conflictos por bloqueo, ausencia, mantenimiento o cambio de demanda. Cada decisión queda registrada con quién, por qué y qué cambió.">
      <RoleGate roles={['admin', 'mostrador']} what="La revisión de excepciones">
        <Result out={out} />
        {list.length === 0 ? <EmptyState title="No hay excepciones abiertas" text="Todas las salidas futuras cumplen las reglas." /> : list.map((ex) => {
          const t = s.trips.find((x) => x.id === ex.tripId)!;
          return (
            <Card key={ex.key} title={`${t.id} · ${tripTitle(s, t)}`} tone={ex.type === 'cambio de demanda' ? 'plain' : 'danger'} action={<Badge tone="warn">{ex.type}</Badge>}>
              <p className="text-lg"><b>Causa:</b> {ex.cause}</p>
              <p className="mt-1 text-lg"><b>Registros afectados:</b> salida {t.id} <TripBadge status={t.status} /> · {tripMeta(s, t)} · {est(s, t.estId).producer}</p>
              <p className="mt-1 text-lg"><b>Alternativas viables:</b> {[...ex.vehicleAlts.map((v) => veh(s, v)!.name), ...(ex.type === 'ausencia' ? ex.vetAlts.map((v) => person(s, v)!.name) : [])].join(', ') || 'ninguna: queda reprogramar'}</p>
              <div className="mt-3"><label className={label} htmlFor={`r${ex.key}`}>Motivo de la decisión</label><input id={`r${ex.key}`} className={input} value={reason[ex.key] ?? ''} onChange={(e) => setReason({ ...reason, [ex.key]: e.target.value })} /></div>
              <div className="mt-3 flex flex-wrap gap-2">
                {ex.type !== 'ausencia' && ex.vehicleAlts.map((v) => <button key={v} className={button.primary} onClick={() => go(ex, 'vehiculo', v)}>Pasar a {veh(s, v)!.name}</button>)}
                {ex.type === 'ausencia' && ex.vetAlts.map((v) => <button key={v} className={button.primary} onClick={() => go(ex, 'veterinario', v)}>Cubre {person(s, v)!.name}</button>)}
                {ex.type === 'cambio de demanda' && <button className={button.earth} onClick={() => go(ex, 'mantener')}>Aceptar el cambio y mantener</button>}
                <button className={button.danger} onClick={() => go(ex, 'reprogramar')}>Reprogramar</button>
              </div>
            </Card>);
        })}
        <Card title="Decisiones tomadas" tone="plain">
          {s.decisions.length === 0 ? <p className="text-lg">Todavía no se tomó ninguna decisión.</p> : <ul className="grid gap-2 text-lg">{[...s.decisions].reverse().map((d) => <li key={d.id} className="border-b border-line/30 pb-2"><b>{d.tripId}</b> · {d.change} · {person(s, d.actor)?.name} · {fmtDT(d.at)}<br />Motivo: {d.reason}</li>)}</ul>}
        </Card>
      </RoleGate>
    </AppPage>
  );
}
