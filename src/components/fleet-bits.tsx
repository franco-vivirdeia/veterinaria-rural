'use client';
import type { ReactNode } from 'react';
import { Badge, Banner } from '@/components/ui';
import { person, veh, est, task, fmtDT } from '@/lib/fleet/engine';
import { useFleet, useMe, type Out } from '@/lib/fleet/store';
import type { Role, State, Trip, TripStatus } from '@/lib/fleet/types';

/** Muestra el contenido solo a los roles indicados; a los demás, un aviso claro. */
export function RoleGate({ roles, children, what }: { roles: Role[]; children: ReactNode; what: string }) {
  const me = useMe();
  if (roles.includes(me.role)) return <>{children}</>;
  return <Banner tone="warn">{what} es para {roles.map((r) => (r === 'admin' ? 'Administración' : r === 'vet' ? 'Veterinarios' : 'Mostrador')).join(' y ')}. Estás como {me.name}: cambiá de persona arriba, en «Ingresar como…».</Banner>;
}

const tone: Record<TripStatus, 'ok' | 'neutral' | 'earth' | 'danger'> = {
  Pedida: 'neutral', Confirmada: 'ok', 'En curso': 'earth', Cerrada: 'neutral', Reprogramada: 'danger', 'En revisión': 'danger',
};
export const TripBadge = ({ status }: { status: TripStatus }) => <Badge tone={tone[status]}>{status}</Badge>;

export function tripTitle(s: State, t: Trip) {
  return `${task(s, t.taskId).name} · ${est(s, t.estId).name}`;
}
export function tripMeta(s: State, t: Trip) {
  return `${fmtDT(t.start)} · ${veh(s, t.vehicleId)?.name ?? 'sin vehículo'} · ${person(s, t.vetId)?.name}`;
}

export function Result({ out, onReload }: { out: Out | null; onReload?: () => void }) {
  if (!out) return null;
  return (
    <div className="grid gap-2">
      <Banner tone={out.ok ? 'ok' : 'error'}>
        {out.message}
        {!out.ok && out.reasons && out.reasons.length > 0 && (
          <ul className="mt-2 list-disc pl-5">{out.reasons.map((r, i) => <li key={i}>{r.text}</li>)}</ul>
        )}
        {!out.ok && onReload && (
          <button type="button" onClick={onReload} className="mt-2 block border-2 border-white px-3 py-2 font-bold underline">Recargar datos</button>
        )}
      </Banner>
    </div>
  );
}

export function download(name: string, text: string, mime: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}
export { useFleet, useMe };
