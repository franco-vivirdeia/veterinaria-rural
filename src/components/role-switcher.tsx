'use client';

import { useEffect, useRef, useState } from 'react';

import { setMe, useFleet, useMe } from '@/lib/fleet/store';

const roleName = { admin: 'Administración', mostrador: 'Mostrador', vet: 'Veterinario' } as const;

// "Ingresar como…": simulado, sin contraseña. Elige una de las personas del estado de ejemplo.
export function RoleSwitcher() {
  const me = useMe();
  const { people } = useFleet();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative min-w-0" ref={box}>
      <button
        aria-expanded={open}
        aria-controls="selector-de-rol"
        className="flex h-14 w-full min-w-0 items-center justify-between gap-3 border-2 border-line bg-white px-3 text-left text-line transition-colors hover:bg-bone"
        onClick={() => setOpen((v) => !v)}
        type="button"
      >
        <span className="min-w-0">
          <span className="block text-xs font-bold leading-none text-ink">Ingresar como…</span>
          <span className="mt-1 block truncate text-base font-bold leading-tight">{me.name}</span>
        </span>
        <svg
          aria-hidden
          className="size-5 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          viewBox="0 0 24 24"
        >
          <path d={open ? 'M5 15l7-7 7 7' : 'M5 9l7 7 7-7'} strokeLinecap="square" />
        </svg>
      </button>
      {open && (
        <div
          className="absolute right-0 top-full z-30 mt-1 w-[calc(100vw-2rem)] border-4 border-line bg-white text-line sm:w-96"
          id="selector-de-rol"
        >
          <p className="border-b-2 border-line bg-bone px-3 py-2 text-sm font-bold">
            Ingresar como… (simulado, sin contraseña)
          </p>
          <ul>
            {people.map((p) => {
              const active = p.id === me.id;
              return (
                <li className="border-b-2 border-line last:border-b-0" key={p.id}>
                  <button
                    aria-pressed={active}
                    className={`flex min-h-14 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors ${active ? 'on-dark bg-brand text-white' : 'hover:bg-bone'}`}
                    onClick={() => {
                      setMe(p.id);
                      setOpen(false);
                    }}
                    type="button"
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-lg font-bold leading-tight">{p.name}</span>
                      <span className="block text-sm">{roleName[p.role]}</span>
                    </span>
                    {active && (
                      <span className="shrink-0 border-2 border-white px-2 py-0.5 text-sm font-bold">
                        Activo
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
