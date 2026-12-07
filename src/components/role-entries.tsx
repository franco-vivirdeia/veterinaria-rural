'use client';

import Link from 'next/link';

import { LoginForm } from '@/components/login-form';
import { useAuth, useMe } from '@/lib/fleet/store';

const entries = [
  {
    n: '01',
    role: 'Administración',
    href: '/panel',
    role_: 'admin',
    text: 'El panel completo: costos, mantenimientos, cierre mensual e historial de cambios.',
    box: 'bg-brand text-white hover:bg-white hover:text-brand',
    dark: true,
  },
  {
    n: '02',
    role: 'Veterinario',
    href: '/mis-salidas',
    role_: 'vet',
    text: 'Tus salidas del día en una sola columna y con botones grandes, para usar en la manga.',
    box: 'bg-earth text-white hover:bg-white hover:text-earth',
    dark: true,
  },
  {
    n: '03',
    role: 'Mostrador',
    href: '/calendario',
    role_: 'mostrador',
    text: 'Calendario, salidas nuevas, urgencias y caminos. Sin costos.',
    box: 'bg-white text-line hover:bg-line hover:text-white',
    dark: false,
  },
];

// "Ingresar como…": cada entrada fija el rol simulado y abre su pantalla.
export function RoleEntries() {
  const a = useAuth();
  const me = useMe();
  if (a.status === 'loading') return <p className="text-xl font-bold">Cargando…</p>;
  if (a.status === 'anon') return <LoginForm />;
  const mine = entries.filter((e) => e.role_ === me.role);
  return (
    <ul className="grid border-4 border-line bg-line ">
      {mine.map((e, i) => (
        <li className={i > 0 ? 'border-t-4 border-line md:border-l-4 md:border-t-0' : ''} key={e.n}>
          <Link
            className={`${e.dark ? 'on-dark' : ''} group flex h-full min-h-56 flex-col justify-between gap-8 p-5 transition-colors sm:p-6 ${e.box}`}
            href={e.href}
          >
            <span>
              <span className="font-display text-xl font-black">{e.n}</span>
              <span className="mt-2 block break-words font-display text-4xl font-black leading-none sm:text-5xl">
                {e.role}
              </span>
              <span className="mt-4 block max-w-sm text-lg leading-7">{e.text}</span>
            </span>
            <span className="flex items-center justify-between border-t-4 border-current pt-3 text-xl font-black">
              Entrar
              <svg
                aria-hidden
                className="size-8"
                fill="none"
                stroke="currentColor"
                strokeWidth={3.5}
                viewBox="0 0 24 24"
              >
                <path d="M3 12h17M13 5l7 7-7 7" strokeLinecap="square" />
              </svg>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
