'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { site } from '@/lib/site';
import { useAuth, useMe } from '@/lib/fleet/store';

const icons: Record<string, string> = {
  '/panel': 'M4 20h16M7 20v-9M12 20V5M17 20v-8',
  '/mis-salidas': 'M12 21s-6-5.2-6-10a6 6 0 1112 0c0 4.8-6 10-6 10zM12 8.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  '/calendario': 'M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM4 10h16M8 3v4M16 3v4',
  '/nueva-salida': 'M12 5v14M5 12h14',
  '/urgencias': 'M13 3L5 13h6l-1 8 8-10h-6l1-8z',
  '/vehiculos': 'M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM17 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z',
  '/mantenimientos': 'M15 5a4 4 0 004.5 5.5L10 20a2 2 0 01-3-3l9.5-9.5A4 4 0 0015 5z',
  '/equipos': 'M4 8l8-4 8 4v8l-8 4-8-4V8zM4 8l8 4 8-4M12 12v8',
  '/establecimientos': 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
  '/caminos': 'M8 21L10 3M16 21L14 3M12 7v2M12 12v2M12 17v2',
  '/cierre-mensual': 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
  '/planes': 'M12 4l9 5-9 5-9-5 9-5zM3 14l9 5 9-5',
  '/excepciones': 'M12 4L3 20h18L12 4zM12 10v4M12 17v.5',
  '/historial': 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2',
  '/etapas': 'M5 21V4M5 5h12l-2 4 2 4H5',
  menu: 'M4 7h16M4 12h16M4 17h16',
};

export function NavIcon({ name, className = 'size-6' }: { name: string; className?: string }) {
  return (
    <svg aria-hidden className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} viewBox="0 0 24 24">
      <path d={icons[name] ?? icons.menu} />
    </svg>
  );
}

// Los cuatro accesos principales de la barra inferior (celular), según el rol.
const primary = {
  admin: ['/panel', '/calendario', '/nueva-salida', '/urgencias'],
  mostrador: ['/calendario', '/nueva-salida', '/urgencias', '/vehiculos'],
  vet: ['/mis-salidas', '/calendario', '/nueva-salida', '/equipos'],
} as const;

function useLinks() {
  const me = useMe();
  const a = useAuth();
  const path = usePathname();
  const links = a.status === 'ready' ? site.nav.filter((l) => l.roles.includes(me.role)) : [];
  const active = (href: string) => path === href || path.startsWith(`${href}/`);
  return { links, active, role: me.role };
}

/** Navegación completa. `side`: columna oscura de escritorio. `grid`: baldosas grandes dentro del menú del celular. */
export function RoleNav({ variant, onNavigate }: { variant: 'side' | 'grid'; onNavigate?: () => void }) {
  const { links, active } = useLinks();
  if (variant === 'side')
    return (
      <nav aria-label="Secciones" className="on-dark min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <ul className="grid gap-1">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                aria-current={active(l.href) ? 'page' : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-base font-medium transition-colors ${active(l.href) ? 'bg-white text-brand shadow-soft' : 'text-white/85 hover:bg-white/10'}`}
                href={l.href}
              >
                <NavIcon className="size-5 shrink-0" name={l.href} />
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  return (
    <nav aria-label="Secciones">
      <ul className="grid grid-cols-2 gap-2.5">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              aria-current={active(l.href) ? 'page' : undefined}
              className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 py-2 text-base font-medium leading-tight transition-colors ${active(l.href) ? 'bg-brand text-white' : 'bg-bone text-ink hover:bg-brand/10'}`}
              href={l.href}
              onClick={onNavigate}
            >
              <NavIcon className="size-5 shrink-0" name={l.href} />
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Barra inferior del celular: cuatro accesos del rol y "Menú" con todo lo demás. */
export function BottomBar({ onMore, open }: { onMore: () => void; open: boolean }) {
  const { links, active, role } = useLinks();
  const items = primary[role].map((h) => links.find((l) => l.href === h)).filter((l) => !!l);
  return (
    <nav
      aria-label="Accesos principales"
      className="fixed inset-x-0 bottom-0 z-30 rounded-t-3xl bg-white/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 shadow-bar backdrop-blur xl:hidden"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-5 gap-1">
        {items.map((l) => (
          <li key={l.href}>
            <Link
              aria-current={active(l.href) ? 'page' : undefined}
              className={`flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[0.7rem] font-medium leading-tight transition-colors ${active(l.href) ? 'bg-brand/10 text-brand' : 'text-ink/70 hover:bg-bone'}`}
              href={l.href}
            >
              <NavIcon className="size-6" name={l.href} />
              <span className="text-center">{l.label}</span>
            </Link>
          </li>
        ))}
        <li>
          <button
            aria-expanded={open}
            className={`flex min-h-16 w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[0.7rem] font-medium leading-tight transition-colors ${open ? 'bg-brand/10 text-brand' : 'text-ink/70 hover:bg-bone'}`}
            onClick={onMore}
            type="button"
          >
            <NavIcon className="size-6" name="menu" />
            Menú
          </button>
        </li>
      </ul>
    </nav>
  );
}
