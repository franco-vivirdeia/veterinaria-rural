'use client';
import { useState } from 'react';
import { Result, RoleGate, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Banner, Card, button, input, label, tile } from '@/components/ui';
import { at, charge, est, estKm, fmtDT, money, person, planUrgent, spans, task, veh } from '@/lib/fleet/engine';
import { createUrgent, type Out } from '@/lib/fleet/store';
import type { Draft } from '@/lib/fleet/types';

export default function Urgencias() {
  const s = useFleet();
  const me = useMe();
  const [estId, setEstId] = useState('e11');
  const [when, setWhen] = useState('2026-12-08T15:30');
  const [vetPick, setVetId] = useState('');
  const vetId = vetPick || s.people.find((p) => p.role === 'vet')?.id || '';
  const [out, setOut] = useState<Out | null>(null);
  const t = task(s, 't1');
  const start = at(when);
  const valid = !Number.isNaN(start);
  const draft: Draft = { estId, taskId: 't1', start, hours: t.hours, equip: t.equip, priority: 1, urgent: true };
  const plan = valid ? planUrgent(s, draft) : null;
  const e = est(s, estId);
  return (
    <AppPage title="Urgencias" description="Alta rápida: busca el primer vehículo apto y, si no hay, te muestra a quién habría que desplazar. Prioridad 1.">
      <RoleGate roles={['admin', 'mostrador']} what="Cargar urgencias">
        <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-2">
          <Card title="Urgencia de parto o cesárea" tone="danger">
            <div className="grid gap-4">
              <div><label className={label} htmlFor="e">Establecimiento</label><select id="e" className={input} value={estId} onChange={(x) => setEstId(x.target.value)}>{s.establishments.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.km} km · {x.road}</option>)}</select></div>
              <div><label className={label} htmlFor="w">Hora de salida</label><input id="w" type="datetime-local" className={input} value={when} onChange={(x) => setWhen(x.target.value)} /></div>
              <div><label className={label} htmlFor="v">Veterinario que sale</label><select id="v" className={input} value={vetId} onChange={(x) => setVetId(x.target.value)}>{s.people.filter((p) => p.role === 'vet').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              <p className="rounded-2xl bg-bone/80 px-4 py-3 text-base leading-7">Lleva caja de partos y caja de cirugía · {t.hours} h · {estKm(e)} km ida y vuelta.</p>
              {valid && <p className="text-base leading-7">Cobro de traslado estimado: <b>{money(charge(estKm(e), true, start, s.config))}</b> {charge(estKm(e), true, start, s.config) > Math.max(estKm(e) * s.config.pricePerKm, s.config.minCharge) && '(con recargo nocturno del 30 %)'}</p>}
            </div>
          </Card>
          <Card title="Qué decide el sistema" tone="earth">
            {!plan ? <p className="text-base">Completá la hora.</p> : plan.mode === 'direct' ? (
              <div className="grid gap-4"><Banner tone="ok">Sale la {veh(s, plan.vehicleId)!.name}: es la primera apta. No se desplaza a nadie.</Banner>
                <button className={`${button.danger} ${button.large} sm:w-full`} onClick={() => { void createUrgent({ actor: me.id, vetId, draft, confirmDisplace: false }).then(setOut); }}>Cargar urgencia</button></div>
            ) : plan.mode === 'displace' ? (
              <div className="grid gap-4"><Banner tone="warn">No hay vehículo libre. Para que salga {veh(s, plan.vehicleId)!.name} hay que desplazar:</Banner>
                {plan.displaced.map((d) => (
                  <div key={d.id} className={`${tile} text-base leading-7`}><b>{task(s, d.taskId).name}</b> (prioridad {d.priority})<br />{est(s, d.estId).name} · {fmtDT(d.start)}<br />Afecta a {person(s, d.vetId)?.name} y a {est(s, d.estId).producer}. Pasa a <Badge tone="danger">Reprogramada</Badge> con el motivo.</div>))}
                <button className={`${button.danger} ${button.large} sm:w-full`} onClick={() => { void createUrgent({ actor: me.id, vetId, draft, confirmDisplace: true }).then(setOut); }}>Confirmar: desplazar y cargar</button></div>
            ) : (
              <div className="grid gap-3"><Banner tone="error">No sale ningún vehículo y no hay salida que se pueda desplazar.</Banner>
                {plan.reasons.map((x) => <div key={x.vehicle.id} className={`${tile} text-base`}><b>{x.vehicle.name}</b><ul className="mt-1 list-disc pl-6">{x.reasons.map((r, i) => <li key={i}>{r.text}</li>)}</ul></div>)}</div>)}
          </Card>
        </div>
        <Result out={out} />
        {valid && <p className="text-sm text-ink/75">Ocupa a la camioneta desde {fmtDT(spans(draft, e, s.config).trip[0])} hasta {fmtDT(spans(draft, e, s.config).trip[1])} (viaje de ida y vuelta incluido).</p>}
      </RoleGate>
    </AppPage>
  );
}
