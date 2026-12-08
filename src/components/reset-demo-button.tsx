'use client';

import { useState } from 'react';

import { resetDemoData, useAuth, useMe } from '@/lib/fleet/store';

// Solo Administración: reinicia los datos de ejemplo (borra lo cargado y vuelve a cargar la demo).
export function ResetDemoButton() {
  const me = useMe();
  const a = useAuth();
  const [msg, setMsg] = useState('');
  if (a.status !== 'ready' || me.role !== 'admin') return msg ? <p className="text-base font-medium">{msg}</p> : null;
  return (
    <div className="grid gap-2">
      <button
        className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-white/15 px-5 py-2 text-base font-medium text-white transition-colors hover:bg-white/25"
        onClick={() => { if (window.confirm('¿Reiniciar los datos de ejemplo? Se borra lo cargado y se vuelve a la demo.')) void resetDemoData().then((r) => setMsg(r.message)); }}
        type="button"
      >
        Reiniciar datos de ejemplo
      </button>
      {msg && <p className="text-base font-medium">{msg}</p>}
    </div>
  );
}
