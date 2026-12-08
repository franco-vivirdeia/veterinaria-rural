'use client';
import { useState } from 'react';
import { Result, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Card, input, label } from '@/components/ui';
import { maintState, money, num } from '@/lib/fleet/engine';
import { saveVehicle, type Out } from '@/lib/fleet/store';
import type { VehicleStatus } from '@/lib/fleet/types';

export default function Vehiculos() {
  const s = useFleet();
  const me = useMe();
  const [out, setOut] = useState<Out | null>(null);
  return (
    <AppPage title="Vehículos" description="La flota con su estado. Un vehículo En taller o Fuera de servicio no se puede reservar.">
      <Result out={out} />
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-2">
        {s.vehicles.map((v) => {
          const ms = s.maintenances.filter((m) => m.vehicleId === v.id).map((m) => maintState(s, m));
          return (
            <Card key={v.id} title={v.name} tone="earth" action={<Badge tone={v.status === 'Disponible' ? 'ok' : 'danger'}>{v.status}</Badge>}>
              <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 text-base">
                <dt className="text-ink/60">Patente</dt><dd className="min-w-0 break-words">{v.plate}</dd>
                <dt className="text-ink/60">Modelo</dt><dd className="min-w-0 break-words">{v.model}</dd>
                <dt className="text-ink/60">Tracción</dt><dd className="min-w-0 break-words">{v.traction}{v.allowedRoads.length < 3 && ' · solo asfalto y ripio'}</dd>
                <dt className="text-ink/60">Kilometraje</dt><dd className="min-w-0 break-words">{num(v.km)} km</dd>
                <dt className="text-ink/60">Consumo</dt><dd className="min-w-0 break-words">{String(v.l100).replace('.', ',')} L cada 100 km</dd>
                {me.role !== 'mostrador' && (<><dt className="text-ink/60">Costo fijo</dt><dd className="min-w-0 break-words">{money(v.daily)} por día</dd></>)}
                <dt className="text-ink/60">Equipamiento fijo</dt><dd className="min-w-0 break-words">{v.fixedEquip}</dd>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                {ms.map((x) => <Badge key={x.m.id} tone={x.state === 'vencido' ? 'danger' : x.state === 'proximo' ? 'warn' : 'ok'}>{x.m.type}: {x.state === 'ok' ? 'al día' : x.state}</Badge>)}
              </div>
              {me.role === 'admin' && (
                <div className="mt-5 rounded-2xl bg-bone/70 p-4"><label className={label} htmlFor={`st-${v.id}`}>Cambiar estado</label>
                  <select id={`st-${v.id}`} className={input} value={v.status} onChange={(e) => void saveVehicle({ actor: me.id, vehicle: { ...v, status: e.target.value as VehicleStatus } }).then(setOut)}>
                    {(['Disponible', 'En taller', 'Fuera de servicio'] as VehicleStatus[]).map((x) => <option key={x}>{x}</option>)}</select>
                  <p className="mt-2 text-sm leading-6 text-ink/75">Si lo sacás de servicio, sus reservas futuras pasan a En revisión.</p>
                </div>)}
            </Card>);
        })}
      </div>
    </AppPage>
  );
}
