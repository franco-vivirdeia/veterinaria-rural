'use client';

import { useState } from 'react';

import { button, input, label } from '@/components/ui';
import { signIn, useAuth } from '@/lib/fleet/store';

// Ingreso real con email y contraseña.
export function LoginForm() {
  const a = useAuth();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid max-w-md gap-4 border-4 border-line bg-white p-5 sm:p-6"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr((await signIn(email, pass)) ?? '');
        setBusy(false);
      }}
    >
      <h2 className="font-display text-3xl font-black text-brand">Ingresar</h2>
      <label className={label}>
        Email
        <input autoComplete="email" className={input} onChange={(e) => setEmail(e.target.value)} required type="email" value={email} />
      </label>
      <label className={label}>
        Contraseña
        <input autoComplete="current-password" className={input} onChange={(e) => setPass(e.target.value)} required type="password" value={pass} />
      </label>
      {(err || a.error) && <p className="border-2 border-line bg-danger p-3 text-base font-bold text-white" role="alert">{err || a.error}</p>}
      <button className={`${button.primary} ${button.large}`} disabled={busy} type="submit">
        {busy ? 'Ingresando…' : 'Entrar'}
      </button>
    </form>
  );
}
