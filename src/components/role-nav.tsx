'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { site } from '@/lib/site';
import { useAuth, useMe } from '@/lib/fleet/store';

// Navegación filtrada por rol. En el celular es una barra horizontal con scroll; en pantallas anchas, una grilla que baja de renglón.
export function RoleNav() {
  const me = useMe();
  const a = useAuth();
  const path = usePathname();
  if (a.status !== 'ready') return null;
  const links = site.nav.filter((l) => l.roles.includes(me.role));
  return (
    <nav aria-label="Secciones" className="border-t-4 border-line bg-bone">
      <ul className="mx-auto flex max-w-7xl snap-x overflow-x-auto md:flex-wrap md:overflow-visible">
        {links.map((l) => {
          const active = path === l.href || path.startsWith(`${l.href}/`);
          return (
            <li className="shrink-0 snap-start border-r-2 border-line md:border-b-2" key={l.href}>
              <Link
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 items-center px-4 text-base font-bold transition-colors sm:px-5 ${active ? 'bg-line text-white' : 'text-line hover:bg-white'}`}
                href={l.href}
              >
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
