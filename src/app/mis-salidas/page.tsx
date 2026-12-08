'use client';
import { useState } from 'react';
import { Result, RoleGate, TripBadge, tripTitle, useFleet, useMe, download } from '@/components/fleet-bits';
import { AppPage, Banner, Card, EmptyState, button, input, label } from '@/components/ui';
import { H, NOW, est, estKm, fmtDT, icsFor, money, mondayOf, shareText, veh } from '@/lib/fleet/engine';
import { closeTrip, startTrip, type Out } from '@/lib/fleet/store';
import type { Trip } from '@/lib/fleet/types';

export default function MisSalidas() {
  const s = useFleet();
  const me = useMe();
  const vets = s.people.filter((p) => p.role === 'vet');
  const [who, setWho] = useState(vets[0]?.id ?? '');
  const owner = me.role === 'vet' ? me.id : who;
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState({ km: '', l: '', amount: '', notes: '' });
  const [out, setOut] = useState<Out | null>(null);
  const week = mondayOf(NOW);
  const mine = s.trips.filter((t) => t.vetId === owner && t.start >= week && t.start < week + 7 * 24 * H).sort((a, b) => a.start - b.start);
  const submit = async (t: Trip) => {
    const r = await closeTrip({ actor: me.id, tripId: t.id, realKm: Number(f.km), fuelL: Number(f.l) || 0, fuelAmount: Number(f.amount) || 0, notes: f.notes });
    setOut(r);
    if (r.ok) setOpen(null);
  };
  return (
    <AppPage title="Mis salidas" description="Tus reservas de la semana, en una sola columna.">
      <RoleGate roles={['vet', 'admin']} what="Mis salidas">
        {me.role === 'admin' && <div className="max-w-sm rounded-card bg-white p-4 shadow-soft"><label className={label} htmlFor="w">Ver las salidas de</label><select id="w" className={input} value={who} onChange={(e) => setWho(e.target.value)}>{vets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
        <Result out={out} />
        <div className="mx-auto grid w-full max-w-2xl gap-4 sm:gap-5">
          {mine.length === 0 && <EmptyState title="No tenés salidas esta semana" text="Cuando reserves una desde «Nueva salida», aparece acá." />}
          {mine.map((t) => {
            const e = est(s, t.estId);
            return (
              <Card key={t.id} title={`${fmtDT(t.start)} · ${e.name}`} tone={t.status === 'En curso' ? 'earth' : 'brand'} action={<TripBadge status={t.status} />}>
                <p className="font-display text-xl font-bold text-ink">{tripTitle(s, t).split(' · ')[0]}</p>
                <p className="mt-1 text-base leading-7 text-ink/80">{veh(s, t.vehicleId)?.name ?? 'Sin vehículo'} · {e.km} km · {e.road} · {estKm(e)} km ida y vuelta</p>
                {t.reason && <p className="mt-3 rounded-2xl bg-danger/10 px-4 py-3 text-base font-medium text-danger">Motivo: {t.reason}</p>}
                {t.frozen && <p className="mt-3 rounded-2xl bg-bone/80 px-4 py-3 text-base">Cerrada: {t.realKm} km reales · traslado {money(t.frozen.charge)}</p>}
                <div className="mt-5 grid gap-3">
                  {t.status === 'Confirmada' && <button className={`${button.primary} ${button.large} sm:w-full`} onClick={() => void startTrip({ actor: me.id, tripId: t.id }).then(setOut)}>Salí hacia el campo</button>}
                  {t.status === 'En curso' && open !== t.id && <button className={`${button.earth} ${button.large} sm:w-full`} onClick={() => { setOpen(t.id); setF({ km: String(estKm(e)), l: '', amount: '', notes: '' }); }}>Volví: cerrar salida</button>}
                  {open === t.id && (
                    <form className="grid gap-4 rounded-2xl bg-bone/80 p-4" onSubmit={(ev) => { ev.preventDefault(); submit(t); }}>
                      <div><label className={label} htmlFor={`k${t.id}`}>Kilómetros reales al volver</label><input id={`k${t.id}`} className={input} inputMode="numeric" value={f.km} onChange={(x) => setF({ ...f, km: x.target.value })} /></div>
                      <div className="grid grid-cols-2 gap-3"><div><label className={label} htmlFor={`l${t.id}`}>Litros cargados</label><input id={`l${t.id}`} className={input} inputMode="decimal" value={f.l} onChange={(x) => setF({ ...f, l: x.target.value })} /></div>
                        <div><label className={label} htmlFor={`a${t.id}`}>Importe ($)</label><input id={`a${t.id}`} className={input} inputMode="numeric" value={f.amount} onChange={(x) => setF({ ...f, amount: x.target.value })} /></div></div>
                      <div><label className={label} htmlFor={`n${t.id}`}>Novedades del vehículo</label><textarea id={`n${t.id}`} className={input} rows={2} value={f.notes} onChange={(x) => setF({ ...f, notes: x.target.value })} /></div>
                      <button className={`${button.primary} ${button.large} sm:w-full`}>Guardar cierre</button>
                      <button type="button" className={`${button.secondary} ${button.large} sm:w-full`} onClick={() => setOpen(null)}>Cancelar</button>
                    </form>)}
                  {t.vehicleId && <button className={`${button.secondary} ${button.large} sm:w-full`} onClick={() => download(`salida-${t.id}.ics`, icsFor(s, t), 'text/calendar')}>Descargar .ics</button>}
                  {t.status === 'Cerrada' && (<>
                    <a className={`${button.secondary} ${button.large} sm:w-full`} target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(shareText(s, t))}`}>Compartir por WhatsApp</a>
                    <button className={`${button.secondary} ${button.large} sm:w-full`} onClick={() => navigator.clipboard?.writeText(shareText(s, t))}>Copiar texto</button></>)}
                </div>
              </Card>);
          })}
        </div>
        <Banner tone="warn">Compartir abre WhatsApp con el texto armado y vos lo mandás a mano: no se envía nada solo.</Banner>
      </RoleGate>
    </AppPage>
  );
}
