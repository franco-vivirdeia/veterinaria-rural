'use client';
import { useState } from 'react';
import { Result, useFleet, useMe } from '@/components/fleet-bits';
import { AppPage, Badge, Card, button, input, label } from '@/components/ui';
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
      <div className="grid gap-6 md:grid-cols-2">
        {s.vehicles.map((v) => {
          const ms = s.maintenances.filter((m) => m.vehicleId === v.id).map((m) => maintState(s, m));
          return (
            <Card key={v.id} title={v.name} tone="earth" action={<Badge tone={v.status === 'Disponible' ? 'ok' : 'danger'}>{v.status}</Badge>}>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-lg">
                <dt className="font-bold">Patente</dt><dd>{v.plate}</dd>
                <dt className="font-bold">Modelo</dt><dd>{v.model}</dd>
                <dt className="font-bold">Tracción</dt><dd>{v.traction}{v.allowedRoads.length < 3 && ' · solo asfalto y ripio'}</dd>
                <dt className="font-bold">Kilometraje</dt><dd>{num(v.km)} km</dd>
                <dt className="font-bold">Consumo</dt><dd>{String(v.l100).replace('.', ',')} L cada 100 km</dd>
                {me.role !== 'mostrador' && (<><dt className="font-bold">Costo fijo</dt><dd>{money(v.daily)} por día</dd></>)}
                <dt className="font-bold">Equipamiento fijo</dt><dd>{v.fixedEquip}</dd>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                {ms.map((x) => <Badge key={x.m.id} tone={x.state === 'vencido' ? 'danger' : x.state === 'proximo' ? 'warn' : 'ok'}>{x.m.type}: {x.state === 'ok' ? 'al día' : x.state}</Badge>)}
              </div>
              {me.role === 'admin' && (
                <div className="mt-4 border-t-2 border-line pt-4"><label className={label} htmlFor={`st-${v.id}`}>Cambiar estado</label>
                  <select id={`st-${v.id}`} className={input} value={v.status} onChange={(e) => setOut(saveVehicle({ actor: me.id, vehicle: { ...v, status: e.target.value as VehicleStatus } }))}>
                    {(['Disponible', 'En taller', 'Fuera de servicio'] as VehicleStatus[]).map((x) => <option key={x}>{x}</option>)}</select>
                  <p className="mt-2 text-base">Si lo sacás de servicio, sus reservas futuras pasan a En revisión.</p>
                </div>)}
            </Card>);
        })}
      </div>
    </AppPage>
  );
}
