import { AppPage, Badge, Card } from '@/components/ui';

const stages: { n: number; title: string; state: 'Hecha' | 'Esta entrega' | 'Próxima' | 'Pendiente'; items: string[] }[] = [
  { n: 1, title: 'Parte visual con datos locales', state: 'Hecha', items: ['Todas las pantallas del alcance, navegables por rol (simulado, sin contraseña).', 'Datos de ejemplo guardados en el navegador: 4 vehículos, 6 equipos, 6 tareas, 15 campos, 40 salidas.', 'Reglas de reserva funcionando en pantalla (sin servidor): se pueden probar y ver los motivos de cada rechazo.'] },
  { n: 2, title: 'Modelo y motor de reglas', state: 'Próxima', items: ['Entidades, ids, relaciones y tabla de transiciones de estado.', 'Reloj, unidades y redondeos fijados con pruebas chicas.', 'Separar dato editable, cálculo derivado y foto histórica.'] },
  { n: 3, title: 'Base de datos y permisos', state: 'Esta entrega', items: ['Proyecto Supabase, esquema SQL, datos de ejemplo y .env.example.', 'Ingreso con email y contraseña, un solo rol por usuario, políticas RLS por rol.'] },
  { n: 4, title: 'Operaciones atómicas', state: 'Pendiente', items: ['Reservar vehículo y equipos, y desplazar por urgencia, en una sola operación de base de datos.', 'Id de comando (repetir no duplica), revisión esperada, bloqueo de filas y rollback.'] },
  { n: 5, title: 'Flujo completo, fallos y conciliación', state: 'Pendiente', items: ['Borrador, revisión, confirmación y cierre persistidos; doble envío, edición vieja, recurso agotado.', 'Totales reconstruidos desde eventos y comparados con ficha, resumen y CSV.'] },
  { n: 6, title: 'Pruebas, README y entrega', state: 'Pendiente', items: ['Suite reproducible con dos sesiones, RLS y rollback.', 'README con recorrido de demo, matriz por rol y conciliación de un caso; avance funcional el día 11.'] },
];
export default function Etapas() {
  return (
    <AppPage title="Etapas del proyecto" description="Hoja de ruta para terminar todo el encargo. Hoy estamos en la etapa 1: solo lo visual, sin base de datos.">
      {stages.map((st) => (
        <Card key={st.n} title={`Etapa ${st.n} · ${st.title}`} tone={st.state === 'Esta entrega' ? 'brand' : 'plain'} action={<Badge tone={st.state === 'Esta entrega' ? 'ok' : 'neutral'}>{st.state}</Badge>}>
          <ul className="grid list-disc gap-2 pl-5 text-base leading-7">{st.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </Card>))}
    </AppPage>
  );
}
