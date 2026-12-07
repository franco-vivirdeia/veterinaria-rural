'use client';

import { resetDemo } from '@/lib/fleet/store';

export function ResetDemoButton() {
  return (
    <button
      className="inline-flex min-h-12 items-center justify-center border-2 border-white bg-transparent px-5 py-2 text-base font-bold text-white transition-colors hover:bg-white hover:text-brand"
      onClick={() => {
        if (window.confirm('Se borran los cambios que hiciste y vuelven los datos de ejemplo. ¿Restablecer?'))
          resetDemo();
      }}
      type="button"
    >
      Restablecer datos de ejemplo
    </button>
  );
}
