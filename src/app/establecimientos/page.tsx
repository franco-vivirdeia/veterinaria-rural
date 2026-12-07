'use client';
import { useState } from 'react';
import { RoleGate, Result, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Card, button, input, label } from '@/components/ui';
import { saveEstablishment, type Out } from '@/lib/fleet/store';
import type { Establishment, Road } from '@/lib/fleet/types';

const blank = (n: number): Establishment => ({ id: `e${n}`, name: '', partido: '25 de Mayo', km: 10, road: 'asfalto', producer: '' });

export default function Establecimientos() {
  const s = useFleet();
  const me = useMe();
  const [f, setF] = useState<Establishment | null>(null);
  const [out, setOut] = useState<Out | null>(null);
  const set = (k: keyof Establishment, v: string | number) => f && setF({ ...f, [k]: v } as Establishment);
  return (
    <AppPage title="Establecimientos" description="Campos de ejemplo. La distancia se carga a mano, en kilómetros desde la veterinaria." action={<button className={button.primary} onClick={() => { setF(blank(s.establishments.length + 1)); setOut(null); }}>Agregar campo</button>}>
      <RoleGate roles={['admin', 'mostrador']} what="Establecimientos">
        {f && (
          <Card title={s.establishments.some((x) => x.id === f.id) ? `Editar ${f.name}` : 'Campo nuevo'} tone="earth">
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); const r = saveEstablishment({ actor: me.id, e: { ...f, producer: f.producer || `Productor ${f.name}` } }); setOut(r); if (r.ok) setF(null); }}>
              <div><label className={label} htmlFor="n">Nombre</label><input id="n" className={input} value={f.name} onChange={(e) => set('name', e.target.value)} /></div>
              <div><label className={label} htmlFor="p">Partido</label><input id="p" className={input} value={f.partido} onChange={(e) => set('partido', e.target.value)} /></div>
              <div><label className={label} htmlFor="k">Distancia (km)</label><input id="k" className={input} inputMode="numeric" value={f.km} onChange={(e) => set('km', Number(e.target.value) || 0)} /></div>
              <div><label className={label} htmlFor="r">Tipo de camino</label><select id="r" className={input} value={f.road} onChange={(e) => set('road', e.target.value as Road)}><option>asfalto</option><option>ripio</option><option>tierra</option></select></div>
              <div className="sm:col-span-2"><label className={label} htmlFor="pr">Productor (genérico)</label><input id="pr" className={input} value={f.producer} onChange={(e) => set('producer', e.target.value)} /></div>
              <div className="flex gap-3 sm:col-span-2"><button className={button.primary}>Guardar</button><button type="button" className={button.secondary} onClick={() => setF(null)}>Cancelar</button></div>
            </form>
          </Card>)}
        <Result out={out} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[...s.establishments].sort((a, b) => a.km - b.km).map((e) => (
            <div key={e.id} className="border-2 border-line bg-white p-4">
              <p className="font-display text-xl font-bold">{e.name}</p>
              <p className="text-lg">{e.partido} · {e.km} km · ida y vuelta {e.km * 2} km</p>
              <p className="text-lg">{e.producer}</p>
              <div className="mt-2 flex items-center justify-between"><Badge tone={e.road === 'tierra' ? 'earth' : 'neutral'}>{e.road}</Badge>
                <button className={button.secondary} onClick={() => { setF(e); setOut(null); window.scrollTo({ top: 0 }); }}>Editar</button></div>
            </div>))}
        </div>
      </RoleGate>
    </AppPage>
  );
}
