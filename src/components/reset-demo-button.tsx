'use client';

import { useState } from 'react';

import { loadDemoData, useAuth, useFleet, useMe } from '@/lib/fleet/store';

// Solo Administración y solo mientras no haya salidas: carga las salidas de ejemplo en la base.
export function ResetDemoButton() {
  const me = useMe();
  const a = useAuth();
  const s = useFleet();
  const [msg, setMsg] = useState('');
  if (a.status !== 'ready' || me.role !== 'admin' || s.trips.length) return msg ? <p className="text-base font-medium">{msg}</p> : null;
  return (
    <div className="grid gap-2">
      <button
        className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-white/15 px-5 py-2 text-base font-medium text-white transition-colors hover:bg-white/25"
        onClick={() => void loadDemoData().then((r) => setMsg(r.message))}
        type="button"
      >
        Cargar salidas de ejemplo
      </button>
      {msg && <p className="text-base font-medium">{msg}</p>}
    </div>
  );
}
