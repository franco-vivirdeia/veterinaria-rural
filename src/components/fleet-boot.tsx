'use client';

import { useEffect, type ReactNode } from 'react';

import { LoginForm } from '@/components/login-form';
import { bootFleet, clearNotice, useAuth } from '@/lib/fleet/store';

const points = [
  'Quién sale, con qué camioneta y a qué hora.',
  'Avisos de service y de caminos de tierra con lluvia.',
  'Pensada para el celular, también en la manga.',
];

/** Conecta con la base al abrir la app y, sin sesión, muestra el ingreso en lugar de las pantallas. */
export function FleetBoot({ url, apiKey, children }: { url: string; apiKey: string; children: ReactNode }) {
  const a = useAuth();
  useEffect(() => { void bootFleet(url, apiKey); }, [url, apiKey]);
  if (a.status === 'ready')
    return (
      <>
        {a.notice && (
          <div className="mx-auto mt-3 w-full max-w-6xl px-4 sm:px-6" role="alert">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-danger px-4 py-3 text-base font-medium text-white shadow-soft">
              <span className="min-w-0 break-words">{a.notice}</span>
              <button className="min-h-11 shrink-0 rounded-xl bg-white/15 px-4 hover:bg-white/25" onClick={clearNotice} type="button">Cerrar</button>
            </div>
          </div>
        )}
        {children}
      </>
    );
  return (
    <main className="mx-auto grid w-full max-w-5xl items-center gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:min-h-[75dvh] lg:grid-cols-2 lg:gap-12">
      <section className="on-dark rounded-card bg-brand p-6 text-white shadow-lift sm:p-10 lg:order-1">
        <p className="inline-block rounded-full bg-white/15 px-3 py-1 text-sm font-medium">Veterinaria La Rural · 25 de Mayo</p>
        <h1 className="mt-4 font-display text-3xl font-bold leading-tight sm:text-4xl">La Rural · Flota</h1>
        <p className="mt-3 text-base leading-7 text-white/85">
          Herramienta interna para planificar las camionetas, los equipos portátiles y las salidas a campo.
        </p>
        <ul className="mt-5 hidden gap-3 sm:grid">
          {points.map((p) => (
            <li className="flex items-start gap-3 text-base leading-6 text-white/90" key={p}>
              <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-white/70" />
              {p}
            </li>
          ))}
        </ul>
      </section>
      <div className="min-w-0 lg:order-2">
        {a.status === 'loading' ? (
          <div className="rounded-card bg-white p-8 text-center text-base font-medium text-ink/75 shadow-soft" role="status">
            Cargando…
          </div>
        ) : (
          <LoginForm />
        )}
      </div>
    </main>
  );
}
