import type { ReactNode } from 'react';

// Piezas de pantalla de la herramienta. Estilo suave: fondos tonales, sombras difusas, esquinas redondeadas, sin líneas marcadas.
// Leen los tokens de globals.css: brand (pasto), earth (flota), accent (SOLO alertas), danger (error/vencido),
// bone (fondo crema), ink (texto). Mobile first: todo en una columna y botones de al menos 48 px de alto.

const btn =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-center text-base font-medium leading-tight transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100';

export const button = {
  /** Acción principal: verde pasto. */
  primary: `${btn} bg-brand text-white shadow-soft hover:bg-brand/90`,
  /** Acción secundaria: verde tonal. */
  secondary: `${btn} bg-brand/10 text-brand hover:bg-brand/15`,
  /** Acción destructiva o de rechazo: rojo. */
  danger: `${btn} bg-danger text-white shadow-soft hover:bg-danger/90`,
  /** Acción sobre la flota: marrón tierra. */
  earth: `${btn} bg-earth text-white shadow-soft hover:bg-earth/90`,
  /** Se agrega al final de cualquiera para botones de manga (veterinario en el celular): alto 56 px, ancho completo en celular. */
  large: 'min-h-14 px-6 text-lg w-full sm:w-auto',
  /** Ancho completo en celular, automático desde sm. */
  full: 'w-full sm:w-auto',
};

export const input =
  'mt-1.5 block min-h-12 w-full rounded-2xl bg-bone/80 px-4 py-3 text-base text-ink ring-1 ring-ink/5 transition placeholder:text-ink/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/40 disabled:opacity-60';
/** Etiqueta visible sobre cada campo. */
export const label = 'block text-sm font-medium text-ink/80';
/** Un renglón o bloque interior dentro de una tarjeta: fondo tonal, sin borde. */
export const tile = 'rounded-2xl bg-bone/70 p-4';

/** Una pantalla: título, descripción, acción principal y el contenido en una columna (grilla desde lg). */
export function AppPage(props: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 max-w-2xl">
          <h1 className="break-words font-display text-3xl font-bold leading-tight tracking-tight text-brand sm:text-4xl">
            {props.title}
          </h1>
          {props.description && <p className="mt-2 text-base leading-7 text-ink/80">{props.description}</p>}
        </div>
        {props.action && <div className="min-w-0 sm:shrink-0">{props.action}</div>}
      </div>
      <div className="mt-6 grid min-w-0 gap-5 sm:mt-8 sm:gap-6">{props.children}</div>
    </main>
  );
}

const dot = {
  brand: 'bg-brand',
  earth: 'bg-earth',
  warn: 'bg-accent',
  danger: 'bg-danger',
  plain: 'bg-ink/25',
};
/**
 * Un bloque blanco con sombra suave; `title` (con `action` a la derecha) abre la tarjeta con un punto de color.
 * `tone`: brand (por defecto), earth (flota), warn (alertas: fondo amarillo tenue), danger, plain.
 */
export function Card(props: {
  title?: ReactNode;
  action?: ReactNode;
  tone?: keyof typeof dot;
  className?: string;
  children: ReactNode;
}) {
  const tone = props.tone ?? 'brand';
  return (
    <section
      className={`min-w-0 rounded-card shadow-soft ${tone === 'warn' ? 'bg-[color-mix(in_srgb,var(--color-accent)_14%,white)]' : 'bg-white'} ${props.className ?? ''}`}
    >
      {props.title && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
          <h2 className="flex min-w-0 items-center gap-3 font-display text-lg font-bold leading-snug text-brand sm:text-xl">
            <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${dot[tone]}`} />
            <span className="min-w-0 break-words">{props.title}</span>
          </h2>
          {props.action}
        </div>
      )}
      <div className={`px-5 pb-5 sm:px-7 sm:pb-7 ${props.title ? 'pt-4' : 'pt-5 sm:pt-7'}`}>{props.children}</div>
    </section>
  );
}

const statTone = {
  ok: 'bg-brand',
  warn: 'bg-accent',
  danger: 'bg-danger',
  earth: 'bg-earth',
  neutral: 'bg-ink/25',
};
/** Una cifra: poné 2–4 en `grid gap-4 sm:grid-cols-2 lg:grid-cols-3`. `tone` pinta el puntito. */
export function Stat(props: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: keyof typeof statTone;
}) {
  return (
    <div className="min-w-0 rounded-card bg-white p-5 shadow-soft">
      <p className="flex items-start gap-2 text-sm font-medium leading-snug text-ink/80">
        <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${statTone[props.tone ?? 'neutral']}`} />
        {props.label}
      </p>
      <p
        className={`mt-2 break-words font-display text-4xl font-bold leading-none tabular-nums ${props.tone === 'danger' ? 'text-danger' : 'text-brand'}`}
      >
        {props.value}
      </p>
      {props.hint && <p className="mt-2 text-sm leading-5 text-ink/70">{props.hint}</p>}
    </div>
  );
}

const tones = {
  ok: 'bg-brand/10 text-brand',
  warn: 'bg-accent/25 text-ink',
  danger: 'bg-danger/10 text-danger',
  neutral: 'bg-ink/10 text-ink',
  earth: 'bg-earth/12 text-earth',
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
      className={`inline-flex max-w-full items-center rounded-xl px-2.5 py-1 text-left text-sm font-medium leading-tight ${tones[key]}`}
    >
      {props.children}
    </span>
  );
}

/** Lo que muestra una lista vacía: un título, una línea de ayuda y la acción que la llena. */
export function EmptyState(props: { title: ReactNode; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start rounded-2xl bg-bone/80 p-5 sm:p-7">
      <div aria-hidden className="grid size-10 place-items-center rounded-full bg-brand/10 text-brand">
        <svg className="size-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path d="M5 12l4.5 4.5L19 7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <p className="mt-3 font-display text-lg font-bold text-brand">{props.title}</p>
      {props.text && <p className="mt-1 max-w-prose text-base leading-7 text-ink/80">{props.text}</p>}
      {props.action && <div className="mt-4">{props.action}</div>}
    </div>
  );
}

const bannerTone = {
  error: { box: 'bg-danger/10', tag: 'Rechazado', tagText: 'text-danger', role: 'alert' as const },
  ok: { box: 'bg-brand/10', tag: 'Listo', tagText: 'text-brand', role: 'status' as const },
  warn: { box: 'bg-accent/20', tag: 'Atención', tagText: 'text-ink', role: 'status' as const },
};
/** Aviso de resultado o rechazo: error (rojo), ok (verde) o warn (amarillo: solo alertas). */
export function Banner(props: { tone: 'error' | 'ok' | 'warn'; children: ReactNode }) {
  const b = bannerTone[props.tone];
  return (
    <div className={`rounded-2xl px-4 py-3.5 sm:px-5 ${b.box}`} role={b.role}>
      <p className={`font-display text-base font-bold ${b.tagText}`}>{b.tag}</p>
      <div className="mt-0.5 min-w-0 break-words text-base leading-7 text-ink">{props.children}</div>
    </div>
  );
}

export type Col<T> = {
  head: string;
  cell: (row: T) => ReactNode;
  /** La celda principal: título de la tarjeta en el celular. */
  primary?: boolean;
  /** Alinear a la derecha en la tabla (números). */
  right?: boolean;
  /** En la tarjeta del celular ocupa todo el ancho. */
  wide?: boolean;
};
/**
 * Tabla responsive: en celular, una tarjeta apilada por fila (celda principal arriba, el resto como pares dato/valor);
 * desde md, una tabla con filas tonales y sin líneas.
 */
export function DataTable<T>(props: { rows: T[]; cols: Col<T>[]; rowKey: (row: T) => string }) {
  const primary = props.cols.find((c) => c.primary) ?? props.cols[0];
  const rest = props.cols.filter((c) => c !== primary);
  return (
    <>
      <ul className="grid gap-3 md:hidden">
        {props.rows.map((r) => (
          <li className={tile} key={props.rowKey(r)}>
            <div className="min-w-0 break-words text-base font-bold text-brand">{primary.cell(r)}</div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
              {rest.map((c) => (
                <div className={`min-w-0 ${c.wide ? 'col-span-2' : ''}`} key={c.head}>
                  <dt className="text-xs font-medium text-ink/60">{c.head}</dt>
                  <dd className="mt-0.5 min-w-0 break-words text-base leading-6">{c.cell(r)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-separate border-spacing-y-1.5 text-left text-base">
          <thead>
            <tr>
              {props.cols.map((c) => (
                <th className={`px-4 py-1 text-xs font-medium text-ink/60 ${c.right ? 'text-right' : ''}`} key={c.head} scope="col">
                  {c.head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r) => (
              <tr className="align-top" key={props.rowKey(r)}>
                {props.cols.map((c) => (
                  <td
                    className={`bg-bone/70 px-4 py-3 first:rounded-l-2xl last:rounded-r-2xl ${c.right ? 'text-right tabular-nums' : ''} ${c === primary ? 'font-bold text-brand' : ''}`}
                    key={c.head}
                  >
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
