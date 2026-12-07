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
      className="grid w-full gap-5 rounded-card bg-white p-6 shadow-lift sm:p-8"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr((await signIn(email, pass)) ?? '');
        setBusy(false);
      }}
    >
      <div>
        <h2 className="font-display text-2xl font-bold text-brand sm:text-3xl">Ingresar</h2>
        <p className="mt-1 text-base text-ink/75">Con tu email y tu contraseña de la veterinaria.</p>
      </div>
      <label className={label}>
        Email
        <input autoComplete="email" className={input} inputMode="email" onChange={(e) => setEmail(e.target.value)} required type="email" value={email} />
      </label>
      <label className={label}>
        Contraseña
        <input autoComplete="current-password" className={input} onChange={(e) => setPass(e.target.value)} required type="password" value={pass} />
      </label>
      {(err || a.error) && (
        <p className="rounded-2xl bg-danger/10 px-4 py-3 text-base font-medium text-danger" role="alert">
          {err || a.error}
        </p>
      )}
      <button className={`${button.primary} ${button.large} sm:w-full`} disabled={busy} type="submit">
        {busy ? 'Ingresando…' : 'Entrar'}
      </button>
    </form>
  );
}
