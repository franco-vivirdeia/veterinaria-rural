import Link from 'next/link';

import { RoleNav } from '@/components/role-nav';
import { RoleSwitcher } from '@/components/role-switcher';
import { hasShell, site } from '@/lib/site';

// El encabezado de todas las rutas (lo renderiza layout.tsx). Marca a la izquierda, "Ingresar como…" a la derecha,
// y debajo la navegación del rol activo (cliente). Los links están en src/lib/site.ts.
export function SiteHeader() {
  if (!hasShell()) return null;
  return (
    <header className="border-b-4 border-line bg-bone md:sticky md:top-0 md:z-20">
      <div className="mx-auto grid max-w-7xl grid-cols-[auto_minmax(0,1fr)] items-stretch gap-3 px-4 py-3 sm:px-6 md:grid-cols-[1fr_22rem]">
        <Link
          className="flex items-center gap-3 font-display text-lg font-black uppercase leading-none tracking-tight text-brand sm:text-2xl"
          href="/"
        >
          {site.logo ? <img alt="" className="h-9 w-auto" src={site.logo} /> : null}
          <span>
            La Rural
            <span className="block text-earth">· Flota</span>
          </span>
        </Link>
        <RoleSwitcher />
      </div>
      <RoleNav />
    </header>
  );
}
