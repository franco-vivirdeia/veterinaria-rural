'use client';

import type { ReactNode } from 'react';

import { useAuth } from '@/lib/fleet/store';

// Estructura de todas las pantallas: con sesión, en pantalla ancha (xl) la columna lateral queda a la izquierda;
// en celular la barra inferior fija reserva su lugar abajo.
export function AppShell({ header, footer, children }: { header: ReactNode; footer: ReactNode; children: ReactNode }) {
  const a = useAuth();
  const ready = a.status === 'ready';
  return (
    <div className={`flex min-h-dvh flex-1 flex-col ${ready ? 'xl:flex-row' : ''}`}>
      {header}
      <div className={`flex min-w-0 flex-1 flex-col ${ready ? 'pb-28 xl:pb-0' : ''}`}>
        <div className="flex-1" id="contenido" tabIndex={-1}>
          {children}
        </div>
        {footer}
      </div>
    </div>
  );
}
