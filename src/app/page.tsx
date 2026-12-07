import Link from 'next/link';

import { RoleEntries } from '@/components/role-entries';
import { button } from '@/components/ui';

// Entrada de la herramienta: sin fotos, solo tipografía, color y grilla. Una palabra gigante cortada, estructura asimétrica.

const cell = {
  sale: 'bg-earth text-white',
  libre: 'bg-white text-ink',
  aviso: 'bg-accent text-line',
  no: 'bg-danger text-white',
  taller: 'bg-ink text-white',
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
    tag: 'bg-accent text-line',
    title: 'Kilómetros que no pasan el service',
    text: 'Cada salida suma kilómetros. Si con ellos la camioneta se pasa del kilometraje del service, avisa antes de confirmar.',
  },
  {
    n: '3',
    tag: 'bg-accent text-line',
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
      {/* Hero: pizarrón de ejemplo a la derecha, palabra gigante cortada abajo */}
      <section className="overflow-hidden border-b-4 border-line bg-bone">
        <div className="relative z-10 mx-auto grid max-w-7xl gap-8 px-4 pt-8 sm:px-6 sm:pt-12 lg:grid-cols-12 lg:-mb-20">
          <div className="min-w-0 lg:col-span-7">
            <p className="inline-block border-2 border-line bg-white px-3 py-1 text-base font-bold text-line">
              Veterinaria La Rural · 25 de Mayo, Buenos Aires · desde 1965
            </p>
            <p className="mt-6 break-words font-display text-4xl font-black leading-[0.98] tracking-tight text-line sm:text-6xl">
              Quién sale, con qué camioneta y a qué hora.
            </p>
            <p className="mt-5 max-w-prose text-xl leading-8">
              Herramienta interna para planificar las camionetas, los equipos portátiles y las salidas a
              campo. Estados que se leen de un vistazo, también en la manga y con poca señal.
            </p>
            <div className="mt-6">
              <a className={`${button.primary} ${button.large}`} href="#ingresar">
                Ingresar como…
              </a>
            </div>
          </div>
          <div className="min-w-0 lg:col-span-5 lg:pt-4">
            <div className="border-4 border-line bg-white">
              <table className="w-full table-fixed border-collapse text-center">
                <caption className="border-b-4 border-line bg-line px-3 py-2 text-left font-display text-lg font-bold text-white">
                  Pizarrón de ejemplo: semana
                </caption>
                <thead>
                  <tr>
                    <td className="w-[4.5rem] border-b-2 border-r-2 border-line sm:w-32" />
                    {days.map((d) => (
                      <th
                        className="border-b-2 border-r-2 border-line py-2 text-sm font-black text-line last:border-r-0"
                        key={d}
                        scope="col"
                      >
                        {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {board.map((r) => (
                    <tr key={r.name}>
                      <th
                        className="border-b-2 border-r-2 border-line px-1 py-3 text-left text-sm font-black leading-tight text-line last:border-b-0 sm:px-3"
                        scope="row"
                      >
                        <span className="sm:hidden">{r.short}</span>
                        <span className="hidden sm:inline">{r.name}</span>
                      </th>
                      {r.row.map((c, i) => (
                        <td
                          className={`break-words border-b-2 border-r-2 border-line px-0.5 py-3 text-xs font-bold leading-tight last:border-r-0 sm:text-sm ${cell[c]}`}
                          key={i}
                        >
                          {text[c]}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="border-t-2 border-line px-3 py-2 text-sm leading-5">
                Aviso: service próximo. No sale: service vencido o camino bloqueado. Datos de ejemplo.
              </p>
            </div>
          </div>
        </div>
        <h1
          aria-label="Flota"
          className="-ml-[2vw] mt-8 h-[0.6em] select-none overflow-hidden whitespace-nowrap font-display text-[36vw] font-black leading-[0.8] tracking-tighter text-brand lg:mt-0"
        >
          FLOTA
        </h1>
      </section>

      {/* Ingresar como… */}
      <section className="scroll-mt-4 bg-bone py-12 sm:py-16" id="ingresar">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-display text-4xl font-black leading-none text-line sm:text-6xl">
              Ingresar como…
            </h2>
            <p className="max-w-md text-lg leading-7">
              Es simulado, sin contraseña. Después podés cambiar de persona desde el encabezado.
            </p>
          </div>
          <div className="mt-8">
            <RoleEntries />
          </div>
        </div>
      </section>

      {/* Qué resuelve */}
      <section className="border-y-4 border-line bg-white py-12 sm:py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="font-display text-4xl font-black leading-none text-line sm:text-5xl">
              Cuatro reglas que ya no se controlan de memoria
            </h2>
            <p className="mt-4 text-lg leading-7">
              Antes de confirmar una salida, la herramienta las revisa y dice por qué sí o por qué no.
            </p>
          </div>
          <ol className="grid gap-1 border-4 border-line bg-line sm:grid-cols-2 lg:col-span-8">
            {rules.map((r) => (
              <li className="flex min-w-0 flex-col gap-3 bg-bone p-5" key={r.n}>
                <span
                  className={`grid size-12 place-items-center border-2 border-line font-display text-2xl font-black ${r.tag}`}
                >
                  {r.n}
                </span>
                <h3 className="break-words font-display text-2xl font-bold leading-tight text-line">
                  {r.title}
                </h3>
                <p className="text-lg leading-7">{r.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Horarios y urgencias */}
      <section className="bg-bone py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid border-4 border-line lg:grid-cols-12">
            <div className="on-dark flex flex-col justify-between gap-6 bg-line p-5 text-white sm:p-8 lg:col-span-5">
              <p className="font-display text-7xl font-black leading-none sm:text-9xl">24 h</p>
              <p className="font-display text-2xl font-bold leading-tight">
                Urgencias todos los días, los 365 días del año.
              </p>
            </div>
            <dl className="bg-white lg:col-span-7 lg:border-l-4 lg:border-line">
              <div className="border-t-4 border-line p-5 sm:p-6 lg:border-t-0">
                <dt className="font-display text-xl font-bold text-line">Local, pequeños animales</dt>
                <dd className="mt-2 text-lg leading-7">
                  Lunes a viernes de 8 a 12:30 y de 16 a 20. Sábados a la mañana.
                </dd>
              </div>
              <div className="border-t-4 border-line p-5 sm:p-6">
                <dt className="font-display text-xl font-bold text-line">Campo</dt>
                <dd className="mt-3">
                  <ul className="flex flex-wrap gap-2">
                    {campo.map((c) => (
                      <li
                        className="border-2 border-line bg-bone px-3 py-1.5 text-base font-bold text-line"
                        key={c}
                      >
                        {c}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
              <div className="border-t-4 border-line p-5 sm:p-6">
                <dt className="font-display text-xl font-bold text-line">Esta herramienta</dt>
                <dd className="mt-2 text-lg leading-7">
                  Etapa 1: solo la parte visual, con datos de ejemplo. Mirá qué viene después en la{' '}
                  <Link
                    className="font-bold text-brand underline decoration-4 underline-offset-4 hover:bg-brand hover:text-white"
                    href="/etapas"
                  >
                    hoja de ruta
                  </Link>
                  .
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </main>
  );
}
