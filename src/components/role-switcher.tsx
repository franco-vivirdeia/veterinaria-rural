'use client';

import { signOut, useAuth, useMe } from '@/lib/fleet/store';

const roleName = { admin: 'Administración', mostrador: 'Mostrador', vet: 'Veterinario' } as const;

// Quién ingresó y botón para salir. `dark`: sobre el verde de la columna de escritorio; si no, sobre fondo claro.
export function RoleSwitcher({ dark = false }: { dark?: boolean }) {
  const me = useMe();
  const a = useAuth();
  if (a.status !== 'ready') return <div />;
  return (
    <div className={`flex min-w-0 items-center justify-between gap-3 rounded-2xl p-3 ${dark ? 'bg-white/10 text-white' : 'bg-bone text-ink'}`}>
      <span className="min-w-0">
        <span className={`block text-xs font-medium leading-none ${dark ? 'text-white/70' : 'text-ink/70'}`}>{roleName[me.role]}</span>
        <span className="mt-1 block truncate text-base font-medium leading-tight">{me.name}</span>
      </span>
      <button
        className={`min-h-11 shrink-0 rounded-xl px-4 text-base font-medium transition-colors ${dark ? 'bg-white/15 hover:bg-white/25' : 'bg-white text-brand shadow-soft hover:bg-brand/10'}`}
        onClick={() => void signOut()}
        type="button"
      >
        Salir
      </button>
    </div>
  );
}
