'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { BottomBar, NavIcon, RoleNav } from '@/components/role-nav';
import { RoleSwitcher } from '@/components/role-switcher';
import { useAuth, useMe } from '@/lib/fleet/store';
import { hasShell, site } from '@/lib/site';

function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <Link className="flex min-h-11 items-center gap-3 font-display font-bold leading-none tracking-tight" href="/">
      {site.logo ? (
        <img alt="" className="h-9 w-auto" src={site.logo} />
      ) : (
        <span aria-hidden className={`grid size-10 place-items-center rounded-2xl text-base ${dark ? 'bg-white text-brand' : 'bg-brand text-white'}`}>
          LR
        </span>
      )}
      <span className={`text-lg ${dark ? 'text-white' : 'text-brand'}`}>
        La Rural
        <span className={`block text-sm font-medium ${dark ? 'text-white/70' : 'text-earth'}`}>Flota</span>
      </span>
    </Link>
  );
}

// El encabezado de todas las rutas (lo renderiza layout.tsx). Sin sesión: solo la marca. Con sesión:
// celular y tablet = barra superior + barra inferior con 4 accesos + menú desplegable con todo; pantalla ancha (xl) = columna lateral.
export function SiteHeader() {
  const a = useAuth();
  const me = useMe();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);
  if (!hasShell()) return null;
  if (a.status !== 'ready')
    return (
      <header className="px-4 pt-4 sm:px-6 sm:pt-6">
        <div className="mx-auto max-w-6xl">
          <Brand />
        </div>
      </header>
    );
  return (
    <>
      {/* Celular y tablet: barra superior simple */}
      <header className="sticky top-0 z-20 bg-bone/90 px-4 py-2 backdrop-blur xl:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <Brand />
          <button
            aria-label="Abrir el menú"
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-2xl bg-white px-4 text-left shadow-soft"
            onClick={() => setOpen(true)}
            type="button"
          >
            <span className="truncate text-sm font-medium text-ink">{me.name}</span>
            <NavIcon className="size-5 shrink-0 text-brand" name="menu" />
          </button>
        </div>
      </header>

      {/* Escritorio: columna lateral */}
      <aside className="on-dark sticky top-0 hidden h-dvh w-72 shrink-0 flex-col bg-brand text-white xl:flex">
        <div className="px-6 pb-3 pt-6">
          <Brand dark />
        </div>
        <RoleNav variant="side" />
        <div className="p-4">
          <RoleSwitcher dark />
        </div>
      </aside>

      <BottomBar onMore={() => setOpen((o) => !o)} open={open} />

      {open && (
        <div className="fixed inset-0 z-40 xl:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button aria-label="Cerrar el menú" className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} type="button" />
          <div className="sheet-in absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-white p-4 pb-6 shadow-lift sm:mx-auto sm:max-w-xl">
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <p className="font-display text-lg font-bold text-brand">Todas las secciones</p>
              <button className="min-h-11 rounded-xl bg-bone px-4 text-base font-medium text-ink" onClick={() => setOpen(false)} type="button">
                Cerrar
              </button>
            </div>
            <RoleNav onNavigate={() => setOpen(false)} variant="grid" />
            <div className="mt-4">
              <RoleSwitcher />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
