'use client';
import { useState } from 'react';
import type { Config } from '@/lib/fleet/types';
import { Result, RoleGate, useFleet, useMe, download } from '@/components/fleet-bits';
import { AppPage, Badge, Banner, Card, DataTable, EmptyState, button, input, label, tile } from '@/components/ui';
import { NOW, at, charge, monthKey, est, fmtDay, money, monthSummary, num, person, task, veh } from '@/lib/fleet/engine';
import { closeMonth, createAdjustment, resolveAdjustment, saveConfig, type Out } from '@/lib/fleet/store';

export default function CierreMensual() {
  const s = useFleet();
  const me = useMe();
  const [month, setMonth] = useState('2026-11');
  const [out, setOut] = useState<Out | null>(null);
  const m = monthSummary(s, month);
  const closure = s.closures.find((c) => c.month === month);
  const adjs = s.adjustments.filter((a) => s.closures.find((c) => c.id === a.closureId)?.month === month);
  const rows = s.trips.filter((t) => t.status === 'Cerrada' && t.frozen && monthKey(t.start) === month);
  const byProducer = m.producers.reduce((a, p) => a + p.charge, 0);
  const csvTotal = rows.reduce((a, t) => a + t.frozen!.charge, 0);
  const csv = () => {
    const head = 'salida;fecha;veterinario;vehiculo;establecimiento;productor;km;cobro_traslado;costo';
    const body = rows.map((t) => [t.id, fmtDay(t.start), person(s, t.vetId)!.name, veh(s, t.vehicleId)!.name, est(s, t.estId).name, est(s, t.estId).producer, t.frozen!.km, t.frozen!.charge, t.frozen!.cost].join(';'));
    download(`cierre-${month}.csv`, [head, ...body, `TOTAL;;;;;;${m.totalKm};${csvTotal};${m.perVehicle.reduce((a, x) => a + x.tripCosts, 0)}`].join('\n'), 'text/csv');
  };
  const cases = [{ n: 'Caso 1 · 30 km de campo (60 km recorridos)', km: 60, u: false, h: 8 }, { n: 'Caso 2 · 10 km de campo (20 km recorridos)', km: 20, u: false, h: 8 }, { n: 'Caso 3 · urgencia nocturna a las 23:00, 40 km recorridos', km: 40, u: true, h: 23 }];
  return (
    <AppPage title="Cierre mensual" description="Costo por vehículo, cobros por productor y kilómetros por veterinario. Al cerrar, el mes queda en solo lectura." action={
      <div className="sm:w-56"><label className={label} htmlFor="mes">Mes</label><select id="mes" className={input} value={month} onChange={(e) => setMonth(e.target.value)}><option value="2026-11">Noviembre 2026</option><option value="2026-12">Diciembre 2026</option></select></div>}>
      <RoleGate roles={['admin']} what="El cierre mensual">
        {closure ? <Banner tone="ok">Mes cerrado el {fmtDay(closure.closedAt)} por {person(s, closure.by)?.name}. Solo lectura: no se pueden cerrar ni editar salidas de este mes.</Banner>
          : <Banner tone="warn">Mes abierto. Al cerrarlo se congelan costos y cobros.</Banner>}
        <Result out={out} />
        <Card title="Costo por vehículo" tone="earth">
          {m.totalKm === 0 ? <EmptyState title="Sin salidas cerradas en este mes" /> : (
            <DataTable
              rows={m.perVehicle}
              rowKey={(x) => x.v.id}
              cols={[
                { head: 'Vehículo', primary: true, cell: (x) => x.v.name },
                { head: 'Km', right: true, cell: (x) => (x.km ? num(x.km) : '—') },
                { head: 'Costo total', right: true, cell: (x) => (x.km || x.adj ? money(x.total) : '—') },
                { head: 'Mantenimientos', right: true, cell: (x) => money(x.maint) },
                { head: 'Ajustes aplicados', right: true, cell: (x) => money(x.adj) },
                { head: '$ / km', right: true, cell: (x) => (x.perKm != null ? money(x.perKm) : '—') },
              ]}
            />)}
        </Card>
        <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-2">
          <Card title="Cobro de traslados por productor" tone="brand">
            {m.producers.length === 0 ? <EmptyState title="Sin cobros" /> : <ul className="grid gap-2 text-base">{m.producers.map((p) => <li key={p.name} className={`${tile} flex items-center justify-between gap-3`}><span className="min-w-0 break-words">{p.name}<span className="block text-sm text-ink/70">{p.trips} salida(s) · {p.km} km</span></span><b className="shrink-0 text-brand">{money(p.charge)}</b></li>)}</ul>}
          </Card>
          <Card title="Kilómetros por veterinario" tone="brand">
            <ul className="grid gap-2 text-base">{m.byVet.map((v) => <li key={v.p.id} className={`${tile} flex items-center justify-between gap-3`}><span className="min-w-0 break-words">{v.p.name}</span><b className="shrink-0 text-brand">{v.km ? `${num(v.km)} km` : '—'}</b></li>)}</ul>
          </Card>
        </div>
        <Card title="Conciliación" tone="plain">
          <p className="text-base leading-8">Cobro por vehículo: <b>{money(m.totalCharge)}</b> · por productor: <b>{money(byProducer)}</b> · del CSV: <b>{money(csvTotal)}</b> {m.totalCharge === byProducer && byProducer === csvTotal ? <Badge tone="ok">Coinciden</Badge> : <Badge tone="danger">Diferencia: se muestra, no se oculta</Badge>}</p>
        </Card>
        <div className="grid gap-3 sm:flex sm:flex-wrap">
          <button className={button.secondary} onClick={csv} disabled={rows.length === 0}>Exportar CSV</button>
          {!closure && <button className={button.danger} onClick={() => { if (window.confirm('¿Cerrar el mes? Queda en solo lectura.')) void closeMonth({ actor: me.id, month }).then(setOut); }}>Cerrar el mes</button>}
        </div>
        {closure && <AdjustmentForm closureId={closure.id} month={month} />}
        {adjs.length > 0 && <Card title="Ajustes vinculados al cierre" tone="warn">
          <ul className="grid gap-3">{adjs.map((a) => <li key={a.id} className={`${tile} bg-white text-base leading-7`}><Badge tone={a.status === 'pendiente' ? 'warn' : a.status === 'aplicado' ? 'ok' : 'neutral'}>{a.status}</Badge> {veh(s, a.vehicleId)!.name} · {money(a.amount)} · {a.reason} <span className="text-sm text-ink/75">(propuesto por {person(s, a.createdBy)?.name})</span>
            {a.status === 'pendiente' && <div className="mt-3 grid grid-cols-2 gap-2 sm:flex"><button className={button.primary} onClick={() => void resolveAdjustment({ actor: me.id, adjId: a.id, apply: true }).then(setOut)}>Aplicar ajuste</button><button className={button.secondary} onClick={() => void resolveAdjustment({ actor: me.id, adjId: a.id, apply: false }).then(setOut)}>Rechazar</button></div>}</li>)}</ul>
          <p className="mt-3 text-sm text-ink/75">El cierre no se reescribe: un ajuste es un movimiento aparte, vinculado al cierre.</p></Card>}
        <Card title="Tres casos de control del cobro" tone="plain">
          <ul className="grid gap-2 text-base">{cases.map((c) => <li key={c.n} className={`${tile} flex flex-wrap items-center justify-between gap-2`}><span className="min-w-0">{c.n}</span><b className="text-brand">{money(charge(c.km, c.u, at(`2026-12-08T${String(c.h).padStart(2, '0')}:00`), s.config))}</b></li>)}</ul>
          <p className="mt-3 text-sm leading-6 text-ink/75">$ {num(s.config.pricePerKm)} por km, mínimo {money(s.config.minCharge)}, recargo del {Math.round(s.config.nightSurcharge * 100)} % en urgencias de {s.config.nightFrom} a {s.config.nightTo}. (Fecha de referencia: {fmtDay(NOW)}.)</p>
        </Card>
        <ConfigCard />
      </RoleGate>
    </AppPage>
  );
}

function AdjustmentForm({ closureId, month }: { closureId: string; month: string }) {
  const s = useFleet();
  const me = useMe();
  const [vehicle, setVehicle] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [out, setOut] = useState<Out | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(amount.replace(',', '.'));
    if (!vehicle || !Number.isFinite(n) || n === 0 || !reason.trim()) { setOut({ ok: false, message: 'Completá vehículo, un monto distinto de 0 y el motivo.' }); return; }
    setBusy(true);
    const r = await createAdjustment({ actor: me.id, closureId, vehicleId: vehicle, amount: n, reason: reason.trim() });
    setBusy(false);
    setOut(r);
    if (r.ok) { setAmount(''); setReason(''); }  // si falla, lo escrito queda en el formulario
  };
  return (
    <Card title={`Cargar un ajuste al cierre de ${month}`} tone="plain">
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
        <div><label className={label} htmlFor="aj-veh">Vehículo</label>
          <select id="aj-veh" className={input} value={vehicle} onChange={(e) => setVehicle(e.target.value)}><option value="">Elegí un vehículo</option>{s.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
        <div><label className={label} htmlFor="aj-monto">Monto ($, negativo si descuenta)</label><input id="aj-monto" className={input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="aj-motivo">Motivo (obligatorio)</label><input id="aj-motivo" className={input} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
        <div className="sm:col-span-2"><button className={`${button.primary} w-full sm:w-auto`} disabled={busy}>{busy ? 'Guardando…' : 'Cargar ajuste pendiente'}</button></div>
      </form>
      <div className="mt-4"><Result out={out} /></div>
      <p className="mt-3 text-sm text-ink/75">Queda pendiente y vinculado al cierre; no cambia el mes cerrado. Solo los ajustes aplicados suman al costo por vehículo.</p>
    </Card>
  );
}

function ConfigCard() {
  const s = useFleet();
  const me = useMe();
  const [c, setC] = useState<Config>(s.config);
  const [out, setOut] = useState<Out | null>(null);
  const fields: [keyof Config, string][] = [['pricePerKm', 'Tarifa por km ($)'], ['minCharge', 'Mínimo por salida ($)'], ['nightSurcharge', 'Recargo nocturno (0,30 = 30 %)'], ['fuelPrice', 'Precio del litro ($)'], ['rainHours', 'Horas de bloqueo por lluvia'], ['warnPct', 'Aviso de mantenimiento (% restante)']];
  return (
    <Card title="Configuración (la edita Administración)" tone="plain">
      <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void saveConfig({ actor: me.id, config: c }).then(setOut); }}>
        {fields.map(([k, l]) => <div key={k}><label className={label} htmlFor={`cfg-${k}`}>{l}</label><input id={`cfg-${k}`} className={input} inputMode="decimal" value={c[k]} onChange={(e) => setC({ ...c, [k]: Number(e.target.value.replace(',', '.')) || 0 })} /></div>)}
        <div className="flex items-end"><button className={`${button.primary} w-full`}>Guardar configuración</button></div>
      </form>
      <div className="mt-4"><Result out={out} /></div>
    </Card>
  );
}
