'use client';
import { useState } from 'react';
import { Result, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Card, button, input, label } from '@/components/ui';
import { ACTIVE, NOW, fmtDT, startOfDay, task, veh } from '@/lib/fleet/engine';
import { equipLocation, setEquipStatus, transferEquip, type Out } from '@/lib/fleet/store';
import type { EquipStatus } from '@/lib/fleet/types';

export default function Equipos() {
  const s = useFleet();
  const me = useMe();
  const [out, setOut] = useState<Out | null>(null);
  const [to, setTo] = useState<Record<string, string>>({});
  const [day, setDay] = useState('2026-12-08');
  const canMove = me.role !== 'vet';
  return (
    <AppPage title="Equipos portátiles" description="Cada equipo está en un solo lugar a la vez. El cepo portátil solo viaja en 4x4.">
      <Result out={out} />
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
        {s.equipment.map((q) => {
          const loc = equipLocation(s, q.id);
          const next = s.trips.filter((t) => t.equipIds.includes(q.id) && ACTIVE.includes(t.status) && t.start >= startOfDay(NOW)).sort((a, b) => a.start - b.start)[0];
          const tr = to[q.id] ?? s.vehicles[0].id;
          return (
            <Card key={q.id} title={q.name} tone="earth" action={<Badge tone={q.status === 'Apto' ? 'ok' : 'danger'}>{q.status}</Badge>}>
              <p className="text-base leading-7"><span className="text-ink/60">Viaja en</span><br /> {loc ? veh(s, loc)!.name : 'el local (sin camioneta asignada)'}</p>
              <p className="mt-3 text-base leading-7"><span className="text-ink/60">Próxima salida</span><br /> {next ? `${fmtDT(next.start)} · ${task(s, next.taskId).name} (${veh(s, next.vehicleId)?.name})` : 'ninguna reservada'}</p>
              {q.only4x4 && <p className="mt-3"><Badge tone="earth">Solo 4x4</Badge></p>}
              {me.role === 'admin' && (
                <div className="mt-4"><label className={label} htmlFor={`e${q.id}`}>Estado administrativo</label>
                  <select id={`e${q.id}`} className={input} value={q.status} onChange={(e) => void setEquipStatus({ actor: me.id, equipId: q.id, status: e.target.value as EquipStatus }).then(setOut)}>
                    {['Apto', 'En revisión', 'Fuera de servicio'].map((x) => <option key={x}>{x}</option>)}</select></div>)}
              {canMove && (
                <form className="mt-5 grid gap-3 rounded-2xl bg-bone/70 p-4" onSubmit={(e) => { e.preventDefault(); void transferEquip({ actor: me.id, equipId: q.id, toVehicleId: tr, day: Date.parse(`${day}T00:00:00-03:00`) }).then(setOut); }}>
                  <label className={label} htmlFor={`t${q.id}`}>Trasladar a otra camioneta</label>
                  <select id={`t${q.id}`} className={input} value={tr} onChange={(e) => setTo({ ...to, [q.id]: e.target.value })}>{s.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name} ({v.traction})</option>)}</select>
                  <button className={`${button.secondary} bg-white`}>Trasladar</button>
                </form>)}
            </Card>);
        })}
      </div>
      {canMove && <div className="max-w-xs rounded-card bg-white p-4 shadow-soft"><label className={label} htmlFor="dia">Día del traslado</label><input id="dia" type="date" className={input} value={day} onChange={(e) => setDay(e.target.value)} /></div>}
      <Card title="Historial de traslados" tone="plain">
        {s.transfers.length === 0 ? <p className="text-base leading-7">Todavía no hubo traslados. Probá mover el Ecógrafo A a la Camioneta 1 el 09/12: está asignado ese día a otra camioneta y el traslado falla sin cambiar nada.</p> : (
          <ul className="grid gap-3 text-base">{[...s.transfers].reverse().map((t) => <li key={t.id} className="rounded-2xl bg-bone/70 p-4"><Badge tone={t.status === 'Completado' ? 'ok' : 'danger'}>{t.status}</Badge> {s.equipment.find((x) => x.id === t.equipId)!.name} → {veh(s, t.toVehicleId)!.name}{t.reason && ` · ${t.reason}`}</li>)}</ul>)}
      </Card>
    </AppPage>
  );
}
