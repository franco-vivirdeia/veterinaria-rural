'use client';

import Link from 'next/link';

import { LoginForm } from '@/components/login-form';
import { useAuth, useMe } from '@/lib/fleet/store';

const entries = [
  {
    role: 'Administración',
    href: '/panel',
    role_: 'admin',
    text: 'El panel completo: costos, mantenimientos, cierre mensual e historial de cambios.',
    box: 'bg-brand text-white',
    dark: true,
  },
  {
    role: 'Veterinario',
    href: '/mis-salidas',
    role_: 'vet',
    text: 'Tus salidas de la semana en una sola columna y con botones grandes, para usar en la manga.',
    box: 'bg-earth text-white',
    dark: true,
  },
  {
    role: 'Mostrador',
    href: '/calendario',
    role_: 'mostrador',
    text: 'Calendario, salidas nuevas, urgencias y caminos. Sin costos.',
    box: 'bg-brand text-white',
    dark: true,
  },
];

// Entrada según el rol de quien ingresó: abre su pantalla principal.
export function RoleEntries() {
  const a = useAuth();
  const me = useMe();
  if (a.status === 'loading') return <p className="text-base font-medium">Cargando…</p>;
  if (a.status === 'anon') return <LoginForm />;
  const mine = entries.filter((e) => e.role_ === me.role);
  return (
    <ul className="grid gap-4">
      {mine.map((e) => (
        <li key={e.role}>
          <Link
            className={`${e.dark ? 'on-dark' : ''} group flex flex-col justify-between gap-6 rounded-card p-6 shadow-lift transition active:scale-[0.99] sm:p-8 ${e.box}`}
            href={e.href}
          >
            <span>
              <span className="text-sm font-medium text-white/75">Ingresaste como</span>
              <span className="mt-1 block break-words font-display text-3xl font-bold leading-tight sm:text-4xl">
                {e.role}
              </span>
              <span className="mt-3 block max-w-md text-base leading-7 text-white/90">{e.text}</span>
            </span>
            <span className="inline-flex min-h-12 w-fit items-center gap-3 rounded-2xl bg-white px-5 text-base font-medium text-brand">
              Entrar a mi pantalla
              <svg aria-hidden className="size-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} viewBox="0 0 24 24">
                <path d="M4 12h16M14 6l6 6-6 6" />
              </svg>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
