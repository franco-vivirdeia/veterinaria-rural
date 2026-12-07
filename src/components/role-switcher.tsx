'use client';

import { signOut, useAuth, useMe } from '@/lib/fleet/store';

const roleName = { admin: 'Administración', mostrador: 'Mostrador', vet: 'Veterinario' } as const;

// Quién ingresó y botón para salir.
export function RoleSwitcher() {
  const me = useMe();
  const a = useAuth();
  if (a.status !== 'ready') return <div />;
  return (
    <div className="flex h-14 min-w-0 items-center justify-between gap-3 border-2 border-line bg-white px-3">
      <span className="min-w-0">
        <span className="block text-xs font-bold leading-none text-ink">{roleName[me.role]}</span>
        <span className="mt-1 block truncate text-base font-bold leading-tight text-line">{me.name}</span>
      </span>
      <button className="min-h-10 shrink-0 border-2 border-line px-3 text-base font-bold hover:bg-line hover:text-white" onClick={() => void signOut()} type="button">
        Salir
      </button>
    </div>
  );
}
