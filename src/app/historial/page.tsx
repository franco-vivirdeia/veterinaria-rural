'use client';
import { RoleGate, useFleet } from '@/components/fleet-bits';
import { AppPage, Badge, Card } from '@/components/ui';
import { fmtDT, person } from '@/lib/fleet/engine';

export default function Historial() {
  const s = useFleet();
  return (
    <AppPage title="Historial de comandos" description={`Cada cambio es un comando con id, quién, cuándo y revisión esperada. Los eventos guardan el estado anterior y el nuevo. Revisión actual: ${s.rev}.`}>
      <RoleGate roles={['admin']} what="El historial">
        <Card title="Comandos" tone="brand">
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-base">
            <thead><tr className="border-b-2 border-line"><th className="py-2">Id</th><th>Tipo</th><th>Entidad</th><th>Actor</th><th>Rev.</th><th>Resultado</th></tr></thead>
            <tbody>{[...s.commands].reverse().map((c) => <tr key={c.id} className="border-b border-line/30 align-top"><td className="py-2 font-mono text-sm">{c.id}</td><td>{c.type}</td><td>{c.entity}</td><td>{person(s, c.actor)?.name ?? c.actor}<div className="text-sm">{fmtDT(c.at)}</div></td><td>{c.rev ?? '—'}<div className="text-sm">esperada {c.expectedRev ?? '—'}</div></td>
              <td><Badge tone={c.status === 'aplicado' ? 'ok' : 'danger'}>{c.status}</Badge><div>{c.message}</div></td></tr>)}</tbody></table></div>
        </Card>
        <Card title="Eventos confirmados" tone="earth">
          <ul className="grid gap-2 text-lg">{[...s.events].reverse().map((e) => <li key={e.id} className="border-b border-line/30 pb-2"><b>{e.entity} {e.entityId}</b>: {e.from} → {e.to}. {e.effect}{e.reason && ` · Motivo: ${e.reason}`} <span className="text-base">({e.commandId})</span></li>)}</ul>
        </Card>
      </RoleGate>
    </AppPage>
  );
}
