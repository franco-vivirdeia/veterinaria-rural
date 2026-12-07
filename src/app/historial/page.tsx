'use client';
import { RoleGate, useFleet } from '@/components/fleet-bits';
import { AppPage, Badge, Card, DataTable, tile } from '@/components/ui';
import { fmtDT, person } from '@/lib/fleet/engine';

export default function Historial() {
  const s = useFleet();
  return (
    <AppPage title="Historial de comandos" description={`Cada cambio es un comando con id, quién, cuándo y revisión esperada. Los eventos guardan el estado anterior y el nuevo. Revisión actual: ${s.rev}.`}>
      <RoleGate roles={['admin']} what="El historial">
        <Card title="Comandos" tone="brand">
          <DataTable
            rows={[...s.commands].reverse()}
            rowKey={(c) => c.id}
            cols={[
              { head: 'Id', primary: true, cell: (c) => <span className="font-mono text-sm">{c.id}</span> },
              { head: 'Tipo', cell: (c) => c.type },
              { head: 'Entidad', cell: (c) => c.entity },
              { head: 'Actor', cell: (c) => <>{person(s, c.actor)?.name ?? c.actor}<span className="block text-sm text-ink/70">{fmtDT(c.at)}</span></> },
              { head: 'Rev.', cell: (c) => <>{c.rev ?? '—'}<span className="block text-sm text-ink/70">esperada {c.expectedRev ?? '—'}</span></> },
              { head: 'Resultado', wide: true, cell: (c) => <><Badge tone={c.status === 'aplicado' ? 'ok' : 'danger'}>{c.status}</Badge><span className="mt-1.5 block">{c.message}</span></> },
            ]}
          />
        </Card>
        <Card title="Eventos confirmados" tone="earth">
          <ul className="grid gap-3 text-base leading-7">{[...s.events].reverse().map((e) => <li key={e.id} className={tile}><b>{e.entity} {e.entityId}</b>: {e.from} → {e.to}. {e.effect}{e.reason && ` · Motivo: ${e.reason}`} <span className="text-sm text-ink/70">({e.commandId})</span></li>)}</ul>
        </Card>
      </RoleGate>
    </AppPage>
  );
}
