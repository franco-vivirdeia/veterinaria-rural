'use client';
import { useState } from 'react';
import { Result, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Banner, Card, button, input, label } from '@/components/ui';
import { EQUIP_LABEL, at, estKm, fmtDT, inputDT, spans, suggest, monthKm, monthKey, est } from '@/lib/fleet/engine';
import { bookTrip, type Out } from '@/lib/fleet/store';
import type { Draft, EquipKind } from '@/lib/fleet/types';

const KINDS: EquipKind[] = ['ecografo', 'termo', 'cepo', 'cirugia', 'partos'];

export default function NuevaSalida() {
  const s = useFleet();
  const me = useMe();
  const [vetId, setVetId] = useState('');
  const [estId, setEstId] = useState('e12');
  const [taskId, setTaskId] = useState('t3');
  const [when, setWhen] = useState('2026-12-08T06:00');
  const [hours, setHours] = useState('5');
  const [prio, setPrio] = useState('2');
  const [equip, setEquip] = useState<EquipKind[]>(['termo', 'ecografo']);
  const [pick, setPick] = useState('');
  const [out, setOut] = useState<Out | null>(null);
  const [tick, setTick] = useState(0);
  const vets = s.people.filter((p) => p.role === 'vet');
  const vet = me.role === 'vet' ? me.id : vetId || vets[0].id;
  const onTask = (id: string) => { const t = s.tasks.find((x) => x.id === id)!; setTaskId(id); setHours(String(t.hours)); setPrio(String(t.priority)); setEquip(t.equip); setPick(''); };
  const start = at(when);
  const valid = !Number.isNaN(start) && Number(hours) > 0;
  const draft: Draft = { estId, taskId, start, hours: Number(hours) || 1, equip, priority: Number(prio), urgent: false };
  const sug = valid ? suggest(s, draft) : null;
  const chosen = pick || sug?.best?.vehicle.id || '';
  const e = est(s, estId);
  const sp = valid ? spans(draft, e, s.config) : null;
  return (
    <AppPage title="Nueva salida" description="Elegí campo, tarea y horario: el sistema te dice al instante qué vehículo sirve y por qué no sirven los otros.">
      <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-2" key={tick}>
        <Card title="1 · La salida" tone="brand">
          <div className="grid gap-4">
            <div><label className={label} htmlFor="v">Veterinario</label>
              <select id="v" className={input} value={vet} disabled={me.role === 'vet'} onChange={(x) => setVetId(x.target.value)}>{vets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label className={label} htmlFor="e">Establecimiento</label>
              <select id="e" className={input} value={estId} onChange={(x) => setEstId(x.target.value)}>{s.establishments.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.km} km · {x.road}</option>)}</select></div>
            <div><label className={label} htmlFor="t">Tarea</label>
              <select id="t" className={input} value={taskId} onChange={(x) => onTask(x.target.value)}>{s.tasks.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2"><label className={label} htmlFor="w">Fecha y hora de salida</label><input id="w" type="datetime-local" className={input} value={when} onChange={(x) => setWhen(x.target.value)} /></div>
              <div><label className={label} htmlFor="h">Duración (h)</label><input id="h" className={input} inputMode="decimal" value={hours} onChange={(x) => setHours(x.target.value)} /></div>
              <div><label className={label} htmlFor="p">Prioridad</label><select id="p" className={input} value={prio} onChange={(x) => setPrio(x.target.value)}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></div>
            </div>
            <fieldset><legend className={label}>Equipos necesarios</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">{KINDS.map((k) => (
                <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-bone/80 px-3 py-2 text-base has-[:checked]:bg-brand/10 has-[:checked]:text-brand"><input type="checkbox" className="size-6 accent-brand" checked={equip.includes(k)} onChange={(x) => setEquip(x.target.checked ? [...equip, k] : equip.filter((q) => q !== k))} />{EQUIP_LABEL[k]}</label>))}</div></fieldset>
            {sp && <p className="rounded-2xl bg-brand/5 px-4 py-3 text-base leading-7">Viaje de ida: {Math.round(sp.totalHours * 60 / 60 * 10) / 10} h en total (ida, tarea y vuelta) · {estKm(e)} km de ida y vuelta. Ocupa hasta las {fmtDT(sp.trip[1])}.</p>}
          </div>
        </Card>
        <Card title="2 · Vehículo" tone="earth">
          {!sug ? <p className="text-base">Completá fecha y duración.</p> : (
            <div className="grid gap-3">
              {sug.all.map((x) => (
                <label key={x.vehicle.id} className={`block cursor-pointer rounded-2xl p-4 text-base transition-colors ${x.ok ? 'bg-bone/80 has-[:checked]:bg-brand/10' : 'bg-bone/50 text-ink/70'}`}>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <input type="radio" name="veh" className="size-6 accent-brand" disabled={!x.ok} checked={chosen === x.vehicle.id} onChange={() => setPick(x.vehicle.id)} />
                    <b>{x.vehicle.name}</b> <span>{x.vehicle.traction}</span>
                    {x.ok ? <Badge tone="ok">Apta</Badge> : <Badge tone="danger">No sale</Badge>}
                    {sug.best?.vehicle.id === x.vehicle.id && <Badge tone="earth">Sugerida · menos km del mes ({monthKm(s, x.vehicle.id, monthKey(start))} km)</Badge>}
                  </span>
                  {!x.ok && <ul className="mt-3 list-disc pl-6 text-sm leading-6">{x.reasons.map((r, i) => <li key={i}>{r.text}</li>)}</ul>}
                </label>))}
              {!sug.best && <Banner tone="warn">Ningún vehículo apto para esta salida. Podés dejarla Pedida o cambiar el horario.</Banner>}
            </div>)}
          <div className="mt-6 grid gap-3">
            <button className={`${button.primary} ${button.large} sm:w-full`} disabled={!chosen || !valid} onClick={() => { void bookTrip({ actor: me.id, vetId: vet, draft, vehicleId: chosen }).then((r) => { setOut(r); if (r.ok) setTick((t) => t + 1); }); }}>Reservar vehículo y equipos</button>
            <button className={`${button.secondary} ${button.large} sm:w-full`} disabled={!valid} onClick={() => { void bookTrip({ actor: me.id, vetId: vet, draft, vehicleId: null }).then(setOut); }}>Dejar pedida sin vehículo</button>
          </div>
        </Card>
      </div>
      <Result out={out} onReload={() => { setOut(null); setTick((t) => t + 1); }} />
    </AppPage>
  );
}
