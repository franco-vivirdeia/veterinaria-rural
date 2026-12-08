'use client';
import { useState } from 'react';
import { Result, RoleGate, tripTitle, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Banner, Card, button, input, label, tile } from '@/components/ui';
import { fmtDT, person } from '@/lib/fleet/engine';
import { applyProposal, rejectProposal, simulate, type Out } from '@/lib/fleet/store';

export default function Planes() {
  const s = useFleet();
  const me = useMe();
  const [sel, setSel] = useState('P-1');
  const [sim, setSim] = useState<ReturnType<typeof simulate> | null>(null);
  const [reason, setReason] = useState('');
  const [out, setOut] = useState<Out | null>(null);
  const p = s.proposals.find((x) => x.id === sel)!;
  const stale = p.baseRev !== s.rev;
  return (
    <AppPage title="Comparación de planes" description="Compará el plan activo con propuestas versionadas. Simular no toca la agenda; aplicar vuelve a validar todo en una sola operación.">
      <RoleGate roles={['admin', 'mostrador']} what="La comparación de planes">
        <div className="soft-scroll -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">{s.proposals.map((x) => <button key={x.id} className={`${sel === x.id ? button.primary : button.secondary} shrink-0`} onClick={() => { setSel(x.id); setSim(null); setOut(null); }}>{x.id} · {x.status}</button>)}</div>
        <Card title={`${p.id} · ${p.name}`} tone="brand" action={<Badge tone={p.status === 'pendiente' ? 'warn' : p.status === 'aplicada' ? 'ok' : 'danger'}>{p.status}</Badge>}>
          <p className="text-base leading-7"><b>Motivo:</b> {p.reason}</p>
          <p className="mt-1 text-base leading-7 text-ink/80">Creada por {person(s, p.createdBy)?.name} · fecha base {fmtDT(p.baseDate)} · revisión base {p.baseRev} · revisión actual {s.rev}</p>
          {p.decidedBy && <p className="mt-1 text-base leading-7">Decidida por {person(s, p.decidedBy)?.name}: {p.decisionReason}</p>}
          {stale && p.status === 'pendiente' && <div className="mt-3"><Banner tone="warn">Esta propuesta se hizo sobre la revisión {p.baseRev} y la agenda ya está en la {s.rev}. Al aplicarla se rechaza sin tocar nada.</Banner></div>}
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl bg-bone/70 p-4"><h3 className="font-display text-lg font-bold text-ink">Plan activo</h3>
              <ul className="mt-3 grid gap-3 text-base">{p.changes.map((c) => { const t = s.trips.find((x) => x.id === c.tripId)!; return <li key={c.tripId}>{t.id} · {tripTitle(s, t)}<br />{fmtDT(t.start)}</li>; })}</ul></div>
            <div className="rounded-2xl bg-brand/10 p-4"><h3 className="font-display text-lg font-bold text-brand">Propuesta</h3>
              <ul className="mt-3 grid gap-3 text-base">{p.changes.map((c) => { const t = s.trips.find((x) => x.id === c.tripId)!; return <li key={c.tripId}>{t.id} · {tripTitle(s, t)}<br /><b>{fmtDT(c.newStart ?? t.start)}</b></li>; })}</ul></div>
          </div>
          <div className="mt-4 grid gap-3 sm:flex"><button className={button.secondary} onClick={() => setSim(simulate(s, p))}>Simular (no cambia nada)</button></div>
        </Card>
        {sim && (
          <Card title="Resultado de la simulación" tone="earth">
            <div className="grid gap-3 text-base leading-7 sm:grid-cols-3">
              <p className={tile}>Plan activo: <b>{sim.before.satisfied}</b> de {sim.total} salidas con vehículo · pendientes {sim.before.pending}</p>
              <p className={tile}>Con la propuesta: <b>{sim.after.satisfied}</b> de {sim.total} satisfechas · pendientes {sim.after.pending}</p>
              <p className={tile}>Conflictos: <b>{sim.conflicts.length}</b></p>
            </div>
            {sim.conflicts.length === 0 ? <div className="mt-3"><Banner tone="ok">Sin conflictos: todas las reglas se cumplen con el plan propuesto.</Banner></div> :
              <ul className="mt-3 grid gap-2">{sim.conflicts.map((c) => <li key={c.tripId} className={`${tile} bg-white text-base`}><b>{c.tripId}</b><ul className="mt-1 list-disc pl-6">{c.texts.map((t, i) => <li key={i}>{t}</li>)}</ul></li>)}</ul>}
          </Card>)}
        {p.status === 'pendiente' && (
          <Card title="Decisión" tone="plain">
            <label className={label} htmlFor="mot">Motivo (queda registrado con tu nombre)</label>
            <input id="mot" className={input} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="mt-4 grid gap-3 sm:flex">
              <button className={button.primary} onClick={() => void applyProposal({ actor: me.id, proposalId: p.id, expectedRev: p.baseRev, reason }).then(setOut)}>Aplicar plan</button>
              <button className={button.danger} onClick={() => void rejectProposal({ actor: me.id, proposalId: p.id, reason }).then(setOut)}>Rechazar propuesta</button>
            </div>
          </Card>)}
        <Result out={out} onReload={() => setOut(null)} />
      </RoleGate>
    </AppPage>
  );
}
