import Link from 'next/link';

import { RoleEntries } from '@/components/role-entries';

// Entrada de la herramienta: sin fotos; un pizarrón de ejemplo, la entrada del rol y las reglas, en tarjetas suaves.

const cell = {
  sale: 'bg-earth text-white',
  libre: 'bg-brand/10 text-brand',
  aviso: 'bg-accent text-ink',
  no: 'bg-danger text-white',
  taller: 'bg-ink/80 text-white',
};
type Cell = keyof typeof cell;
const text: Record<Cell, string> = {
  sale: 'Sale',
  libre: 'Libre',
  aviso: 'Aviso',
  no: 'No sale',
  taller: 'Taller',
};
const days = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie'];
const board: { name: string; short: string; row: Cell[] }[] = [
  { name: 'Camioneta 1', short: 'Cam. 1', row: ['sale', 'sale', 'libre', 'libre', 'sale'] },
  { name: 'Camioneta 2', short: 'Cam. 2', row: ['sale', 'libre', 'aviso', 'no', 'no'] },
  { name: 'Camioneta 3', short: 'Cam. 3', row: ['libre', 'taller', 'taller', 'libre', 'libre'] },
];

const rules = [
  {
    n: '1',
    tag: 'bg-brand text-white',
    title: 'Vehículo disponible y al día',
    text: 'Una salida solo se agenda con una camioneta libre en ese horario y sin el service vencido. Si no cumple, la herramienta lo dice: No sale.',
  },
  {
    n: '2',
    tag: 'bg-accent text-ink',
    title: 'Kilómetros que no pasan el service',
    text: 'Cada salida suma kilómetros. Si con ellos la camioneta se pasa del kilometraje del service, avisa antes de confirmar.',
  },
  {
    n: '3',
    tag: 'bg-accent text-ink',
    title: 'Camino de tierra con lluvia, solo 4x4',
    text: 'Si llovió en el partido, los caminos de tierra quedan bloqueados para todo lo que no sea 4x4.',
  },
  {
    n: '4',
    tag: 'bg-earth text-white',
    title: 'Equipos libres en ese horario',
    text: 'Un equipo portátil no puede estar en dos salidas a la vez: se asigna solo si está libre en el horario pedido.',
  },
];

const campo = [
  'Planes sanitarios',
  'Inseminación',
  'Ecografías',
  'Revisación de toros',
  'Partos',
  'Cesáreas',
  'Cirugías',
];

export default function Home() {
  return (
    <main>
      {/* Hero: texto y pizarrón de ejemplo */}
      <section className="mx-auto grid max-w-6xl gap-6 px-4 pb-4 pt-6 sm:px-6 sm:pt-10 lg:grid-cols-12 lg:gap-8">
        <div className="min-w-0 lg:col-span-7">
          <p className="inline-block rounded-full bg-white px-4 py-1.5 text-sm font-medium text-brand shadow-soft">
            Veterinaria La Rural · 25 de Mayo, Buenos Aires · desde 1965
          </p>
          <h1 className="mt-5 break-words font-display text-4xl font-bold leading-[1.08] tracking-tight text-brand sm:text-5xl">
            Quién sale, con qué camioneta y a qué hora.
          </h1>
          <p className="mt-4 max-w-prose text-lg leading-8 text-ink/85">
            Herramienta interna para planificar las camionetas, los equipos portátiles y las salidas a
            campo. Estados que se leen de un vistazo, también en la manga y con poca señal.
          </p>
          <div className="mt-6" id="ingresar">
            <RoleEntries />
          </div>
        </div>
        <div className="min-w-0 lg:col-span-5">
          <div className="rounded-card bg-white p-4 shadow-soft sm:p-6">
            <p className="font-display text-lg font-bold text-brand">Pizarrón de ejemplo: semana</p>
            <table className="mt-3 w-full table-fixed border-separate border-spacing-1 text-center">
              <thead>
                <tr>
                  <td className="w-14 sm:w-24" />
                  {days.map((d) => (
                    <th className="py-1 text-xs font-medium text-ink/70" key={d} scope="col">
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {board.map((r) => (
                  <tr key={r.name}>
                    <th className="px-0.5 py-2 text-left text-xs font-bold leading-tight text-brand sm:text-sm" scope="row">
                      <span className="sm:hidden">{r.short}</span>
                      <span className="hidden sm:inline">{r.name}</span>
                    </th>
                    {r.row.map((c, i) => (
                      <td className={`break-words rounded-xl px-0.5 py-3 text-[0.7rem] font-medium leading-tight sm:text-sm ${cell[c]}`} key={i}>
                        {text[c]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-sm leading-5 text-ink/75">
              Aviso: service próximo. No sale: service vencido o camino bloqueado.
            </p>
          </div>
        </div>
      </section>

      {/* Qué resuelve */}
      <section className="mx-auto mt-6 max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="grid gap-6 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-4">
            <h2 className="font-display text-3xl font-bold leading-tight text-brand">
              Cuatro reglas que ya no se controlan de memoria
            </h2>
            <p className="mt-3 text-base leading-7 text-ink/80">
              Antes de confirmar una salida, la herramienta las revisa y dice por qué sí o por qué no.
            </p>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:col-span-8">
            {rules.map((r) => (
              <li className="flex min-w-0 flex-col gap-3 rounded-card bg-white p-5 shadow-soft" key={r.n}>
                <span className={`grid size-11 place-items-center rounded-2xl font-display text-xl font-bold ${r.tag}`}>
                  {r.n}
                </span>
                <h3 className="break-words font-display text-xl font-bold leading-snug text-brand">{r.title}</h3>
                <p className="text-base leading-7 text-ink/85">{r.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Horarios y urgencias */}
      <section className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="on-dark flex flex-col justify-between gap-6 rounded-card bg-brand p-6 text-white shadow-lift sm:p-8 lg:col-span-5">
            <p className="font-display text-7xl font-bold leading-none sm:text-8xl">24 h</p>
            <p className="font-display text-xl font-bold leading-snug">
              Urgencias todos los días, los 365 días del año.
            </p>
          </div>
          <dl className="grid gap-4 rounded-card bg-white p-6 shadow-soft sm:p-8 lg:col-span-7">
            <div>
              <dt className="font-display text-lg font-bold text-brand">Local, pequeños animales</dt>
              <dd className="mt-1 text-base leading-7">Lunes a viernes de 8 a 12:30 y de 16 a 20. Sábados a la mañana.</dd>
            </div>
            <div>
              <dt className="font-display text-lg font-bold text-brand">Campo</dt>
              <dd className="mt-2">
                <ul className="flex flex-wrap gap-2">
                  {campo.map((c) => (
                    <li className="rounded-full bg-brand/10 px-3.5 py-1.5 text-sm font-medium text-brand" key={c}>
                      {c}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
            <div>
              <dt className="font-display text-lg font-bold text-brand">Esta herramienta</dt>
              <dd className="mt-1 text-base leading-7">
                Etapa 3: ingreso real y datos guardados en la base. Mirá qué viene después en la{' '}
                <Link className="font-medium text-brand underline decoration-brand/40 underline-offset-4" href="/etapas">
                  hoja de ruta
                </Link>
                .
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </main>
  );
}
