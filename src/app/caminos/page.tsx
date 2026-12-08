'use client';
import { useState } from 'react';
import { Result, RoleGate, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Card, button, input, label } from '@/components/ui';
import { H, NOW, fmtDT } from '@/lib/fleet/engine';
import { addRain, type Out } from '@/lib/fleet/store';

export default function Caminos() {
  const s = useFleet();
  const me = useMe();
  const partidos = [...new Set(s.establishments.map((e) => e.partido))];
  const [partido, setPartido] = useState(partidos[0]);
  const [mm, setMm] = useState('');
  const [out, setOut] = useState<Out | null>(null);
  const until = (r: { at: number }) => r.at + s.config.rainHours * H;
  return (
    <AppPage title="Estado de caminos" description={`Una lluvia cargada bloquea los caminos de tierra de su zona para camionetas 4x2 durante ${s.config.rainHours} horas. Después se levanta sola.`}>
      <RoleGate roles={['admin', 'mostrador']} what="Estado de caminos">
        <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-2">
          <Card title="Cargar lluvia de hoy" tone="earth">
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void addRain({ actor: me.id, partido, mm: Number(mm) }).then((r) => { setOut(r); if (r.ok) setMm(''); }); }}>
              <div><label className={label} htmlFor="p">Zona (partido)</label><select id="p" className={input} value={partido} onChange={(e) => setPartido(e.target.value)}>{partidos.map((p) => <option key={p}>{p}</option>)}</select></div>
              <div><label className={label} htmlFor="m">Milímetros caídos</label><input id="m" className={input} inputMode="decimal" value={mm} onChange={(e) => setMm(e.target.value)} placeholder="Por ejemplo, 40" /></div>
              <button className={`${button.primary} ${button.large} sm:w-full`}>Guardar lluvia</button>
            </form>
          </Card>
          <Card title="Estado de la tierra hoy" tone="warn">
            <ul className="grid gap-3">{partidos.map((p) => { const r = s.rains.find((x) => x.partido === p && x.at <= NOW && NOW < until(x)); return (
              <li key={p} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-4 text-base"><b className="text-brand">{p}</b>{r ? <Badge tone="warn">Intransitable para 4x2 hasta {fmtDT(until(r))}</Badge> : <Badge tone="ok">Transitable</Badge>}</li>); })}</ul>
          </Card>
        </div>
        <Result out={out} />
        <Card title="Registro de lluvias" tone="plain">
          <ul className="grid gap-3 text-base">{[...s.rains].reverse().map((r) => <li key={r.id} className="rounded-2xl bg-bone/70 p-4"><b className="text-brand">{r.partido}</b> · {r.mm} mm<span className="mt-1 block text-ink/75">Cargada {fmtDT(r.at)} · {NOW < until(r) ? 'bloqueo activo' : 'bloqueo levantado'}</span></li>)}</ul>
        </Card>
      </RoleGate>
    </AppPage>
  );
}
