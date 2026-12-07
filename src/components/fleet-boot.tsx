'use client';

import { useEffect, type ReactNode } from 'react';

import { LoginForm } from '@/components/login-form';
import { bootFleet, clearNotice, useAuth } from '@/lib/fleet/store';

/** Conecta con la base al abrir la app y, sin sesión, muestra el ingreso en lugar de las pantallas. */
export function FleetBoot({ url, apiKey, children }: { url: string; apiKey: string; children: ReactNode }) {
  const a = useAuth();
  useEffect(() => { void bootFleet(url, apiKey); }, [url, apiKey]);
  if (a.status === 'ready')
    return (
      <>
        {a.notice && (
          <div className="border-b-4 border-line bg-danger px-4 py-3 text-base font-bold text-white" role="alert">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
              <span>{a.notice}</span>
              <button className="border-2 border-white px-3 py-2" onClick={clearNotice} type="button">Cerrar</button>
            </div>
          </div>
        )}
        {children}
      </>
    );
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {a.status === 'loading' ? <p className="text-xl font-bold">Cargando…</p> : <LoginForm />}
    </main>
  );
}
