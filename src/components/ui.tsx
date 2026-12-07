import type { ReactNode } from 'react';

// Piezas de pantalla de la herramienta (brutalistas: bordes duros, sin sombras ni esquinas redondeadas).
// Leen los tokens de globals.css: bg-brand (pasto), bg-earth (flota), bg-accent (SOLO alertas), bg-danger (error/vencido),
// bg-bone (fondo), text-ink (texto), border-line (borde casi negro). El foco visible está en globals.css.

const btn =
  'inline-flex min-h-12 items-center justify-center gap-2 border-2 border-line px-5 py-2.5 text-center text-base font-bold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export const button = {
  /** Acción principal: verde pasto. */
  primary: `${btn} bg-brand text-white hover:bg-white hover:text-brand`,
  /** Acción secundaria: blanco con borde. */
  secondary: `${btn} bg-white text-ink hover:bg-line hover:text-white`,
  /** Acción destructiva o de rechazo: rojo. */
  danger: `${btn} bg-danger text-white hover:bg-white hover:text-danger`,
  /** Acción sobre la flota: marrón tierra. */
  earth: `${btn} bg-earth text-white hover:bg-white hover:text-earth`,
  /** Se agrega al final de cualquiera para botones de manga (veterinario en el celular): alto 64 px, letra grande. */
  large: 'min-h-16 px-6 text-xl w-full sm:w-auto',
};

export const input =
  'mt-1.5 block min-h-12 w-full rounded-none border-2 border-line bg-white px-3 py-2 text-lg text-ink placeholder:text-ink/60 disabled:bg-bone disabled:opacity-60';
/** Etiqueta visible sobre cada campo. */
export const label = 'block text-base font-bold text-line';

/** Una pantalla: título enorme con regla gruesa, descripción, acción principal y el contenido en grilla. */
export function AppPage(props: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-[70dvh] bg-bone">
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b-4 border-line pb-5">
          <div className="min-w-0 max-w-full">
            <h1 className="break-words font-display text-4xl font-black leading-none tracking-tight text-brand sm:text-6xl">
              {props.title}
            </h1>
            {props.description && (
              <p className="mt-3 max-w-prose text-lg leading-7 text-ink">{props.description}</p>
            )}
          </div>
          {props.action}
        </div>
        <div className="mt-8 grid gap-6">{props.children}</div>
      </main>
    </div>
  );
}

const cardHead = {
  brand: 'bg-brand text-white',
  earth: 'bg-earth text-white',
  warn: 'bg-accent text-line',
  danger: 'bg-danger text-white',
  plain: 'bg-white text-line',
};
/**
 * Un bloque blanco con borde grueso; `title` (con `action` a la derecha) le da una barra de encabezado.
 * `tone`: brand (por defecto), earth (flota), warn (alertas: amarillo), danger, plain.
 */
export function Card(props: {
  title?: ReactNode;
  action?: ReactNode;
  tone?: keyof typeof cardHead;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 border-2 border-line bg-white ${props.className ?? ''}`}>
      {props.title && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-b-2 border-line px-4 py-3 sm:px-6 ${cardHead[props.tone ?? 'brand']} ${props.tone === 'plain' || props.tone === 'warn' ? '' : 'on-dark'}`}
        >
          <h2 className="min-w-0 break-words font-display text-xl font-bold leading-tight">{props.title}</h2>
          {props.action}
        </div>
      )}
      <div className="p-4 sm:p-6">{props.children}</div>
    </section>
  );
}

const statEdge = {
  ok: 'border-l-brand',
  warn: 'border-l-accent',
  danger: 'border-l-danger',
  earth: 'border-l-earth',
  neutral: 'border-l-line',
};
/** Una cifra: poné 2–4 en `grid gap-4 sm:grid-cols-2 lg:grid-cols-4`. `tone` pinta el lomo izquierdo. */
export function Stat(props: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: keyof typeof statEdge;
}) {
  return (
    <div
      className={`min-w-0 border-2 border-l-[14px] border-line bg-white p-4 ${statEdge[props.tone ?? 'neutral']}`}
    >
      <p className="text-base font-bold text-line">{props.label}</p>
      <p className="mt-1 break-words font-display text-5xl font-black leading-none tabular-nums text-line">
        {props.value}
      </p>
      {props.hint && <p className="mt-2 text-base text-ink">{props.hint}</p>}
    </div>
  );
}

const tones = {
  ok: 'bg-brand text-white',
  warn: 'bg-accent text-line',
  danger: 'bg-danger text-white',
  neutral: 'bg-white text-ink',
  earth: 'bg-earth text-white',
};
const toneAlias = {
  green: 'ok',
  amber: 'warn',
  red: 'danger',
  gray: 'neutral',
  blue: 'earth',
} as const;
type Tone = keyof typeof tones | keyof typeof toneAlias;
/**
 * Estado con color Y texto: ok (verde: disponible, hecho), warn (amarillo: SOLO mantenimiento próximo o camino bloqueado),
 * danger (rojo: vencido, rechazado, error), neutral (gris: sin dato, cerrado), earth (marrón: flota/equipo).
 */
export function Badge(props: { tone?: Tone; children: ReactNode }) {
  const t = props.tone ?? 'neutral';
  const key = t in toneAlias ? toneAlias[t as keyof typeof toneAlias] : (t as keyof typeof tones);
  return (
    <span
      className={`inline-flex items-center border-2 border-line px-2 py-0.5 text-sm font-bold leading-tight ${tones[key]}`}
    >
      {props.children}
    </span>
  );
}

/** Lo que muestra una lista vacía: un título, una línea de ayuda y la acción que la llena. */
export function EmptyState(props: { title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start border-2 border-dashed border-line bg-bone p-6 sm:p-8">
      <div aria-hidden className="grid size-10 place-items-center border-2 border-line bg-white text-line">
        <svg className="size-5" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
          <path d="M5 12h14" strokeLinecap="square" />
        </svg>
      </div>
      <p className="mt-4 font-display text-2xl font-bold text-line">{props.title}</p>
      {props.text && <p className="mt-1 max-w-prose text-lg text-ink">{props.text}</p>}
      {props.action && <div className="mt-5">{props.action}</div>}
    </div>
  );
}

const bannerTone = {
  error: { box: 'bg-danger text-white', tag: 'Rechazado', role: 'alert' as const },
  ok: { box: 'bg-brand text-white', tag: 'Listo', role: 'status' as const },
  warn: { box: 'bg-accent text-line', tag: 'Atención', role: 'status' as const },
};
/** Aviso de resultado o rechazo: error (rojo), ok (verde) o warn (amarillo: solo alertas). */
export function Banner(props: { tone: 'error' | 'ok' | 'warn'; children: ReactNode }) {
  const b = bannerTone[props.tone];
  return (
    <div
      className={`flex flex-col border-2 border-line sm:flex-row ${b.box} ${props.tone === 'warn' ? '' : 'on-dark'}`}
      role={b.role}
    >
      <p className="border-b-2 border-line px-4 py-2 font-display text-lg font-black sm:min-w-36 sm:border-b-0 sm:border-r-2">
        {b.tag}
      </p>
      <div className="min-w-0 break-words px-4 py-2 text-lg font-medium leading-7">{props.children}</div>
    </div>
  );
}
