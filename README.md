# La Rural · Flota

Planificación de flota de Veterinaria La Rural (25 de Mayo, Buenos Aires): camionetas, equipos portátiles y salidas a campo. Pensada para usarse primero desde el celular (una columna, botones grandes).

## Cuentas de prueba

| Rol | Usuario | Clave |
|---|---|---|
| Administración | administracion@larural.test | Rural-Admin-2026! |
| Mostrador | mostrador@larural.test | Rural-Mostrador-2026! |
| Veterinario (Dr. Martín Ferreyra) | martin.ferreyra@larural.test | Rural-Vet1-2026! |
| Veterinaria (Dra. Lucía Benítez) | lucia.benitez@larural.test | Rural-Vet2-2026! |
| Veterinario (Dr. Tomás Ibarra) | tomas.ibarra@larural.test | Rural-Vet3-2026! |

Son solo para probar. Antes de usar la app en serio, cambiá las claves desde Supabase (Authentication > Users).

## Qué puede hacer cada rol

| Pantalla | Administración | Mostrador | Veterinario |
|---|---|---|---|
| Inicio, panel, calendario | Ve todo | Ve todo, sin costos | Ve todo, sin costos |
| Nueva salida | Sí | Sí (a nombre de cualquier veterinario) | Sí (a su nombre) |
| Urgencias | Sí | Sí | Sí |
| Mis salidas (iniciar y cerrar) | Todas | Todas | Solo las suyas |
| Vehículos y costos | Edita y ve costos | Solo mira | Solo mira |
| Mantenimientos | Sí (solo administración) | No | No |
| Equipos (estado y traslados) | Sí | Sí (traslados) | Solo mira |
| Establecimientos y caminos | Sí | Alta y edición; lluvias | Solo mira |
| Planes (propuestas de reprogramación) | Crea, aprueba y rechaza | Aprueba y rechaza | Solo mira |
| Excepciones | Resuelve | Resuelve | Solo mira |
| Cierre mensual y ajustes | Sí | No | No |
| Historial | Ve todo | Ve todo | Ve todo |

Los costos (por vehículo, facturación y mantenimientos con precio) los protege la base de datos: quien no es administración no los recibe. El veterinario solo ve la facturación de sus propias salidas.

## Cómo funciona

**Salida.** Se elige establecimiento, tarea, día y hora. La duración del viaje sale de los kilómetros y del tipo de camino (asfalto o tierra, con velocidades configurables); el trayecto es ida y vuelta. Estados: Pedida, Confirmada, En curso, Cerrada, Reprogramada, En revisión.

**Reglas al reservar** (las controla la base de datos, en una sola operación: o se guarda todo o no se guarda nada):
- El vehículo tiene que estar Disponible (no en taller ni fuera de servicio).
- Sin mantenimientos vencidos por kilómetros o por fecha. Si la salida hace pasar el service, las cubiertas o los frenos, se rechaza.
- El vehículo debe poder entrar al camino (el 4x2 no entra a tierra si llovió en ese partido durante las horas configuradas).
- Sin solapes: ni el vehículo ni los equipos pueden estar en dos salidas a la vez.
- Los equipos tienen que ser los que pide la tarea (ecógrafo, termo de semen, cepo, caja de cirugía, caja de partos) y estar Aptos. El cepo solo viaja en 4x4.
- Dos personas reservando lo último disponible al mismo tiempo: la segunda recibe un rechazo claro, sin duplicados.
- Si la agenda cambió mientras se decidía (revisión vieja), se rechaza sin tocar nada.

**Urgencias.** Pueden desplazar salidas comunes. Antes de hacerlo, la app muestra cuáles se mueven y pide confirmación. Las desplazadas quedan En revisión para reprogramarlas.

**Cerrar salida.** El veterinario carga kilómetros reales, litros y monto de combustible y notas. Se congelan precio por km, mínimo, recargo nocturno, precio de combustible y costos, para que cambios futuros de configuración no alteren salidas cerradas.

**Cierre mensual.** Administración cierra el mes; después de eso, una salida de un mes cerrado solo se corrige con ajustes, que quedan pendientes hasta que se aplican o se rechazan.

**Planes.** Propuestas de reprogramación masiva. Se simulan antes de aplicar y solo se aplican si la agenda sigue en la revisión en la que se armaron.

**Excepciones.** Salidas con problemas (vehículo en taller, veterinario ausente, etc.). Se resuelve cambiando vehículo o veterinario, manteniendo o reprogramando, siempre con motivo; queda registrado.

**Trazabilidad.** Cada acción guarda un comando (quién, cuándo, con qué datos) y eventos con el antes y el después. Se ven en Historial y Etapas. Repetir el mismo comando no duplica nada.

Valores de ejemplo de la configuración: $1.100 por km, mínimo $25.000, recargo nocturno 30 %, combustible $1.450 por litro, lluvia 48 h, aviso de mantenimiento al 10 %.

## Para el equipo técnico

- Next.js, con la base y el ingreso en Supabase. La clave pública y la URL están configuradas como secretos del proyecto.
- Scripts SQL en `supabase/`, en este orden: `schema.sql` (tablas y permisos por rol), `permisos.sql`, `etapa3.sql` (permisos de mostrador y revisión), `etapa4.sql` (funciones `trip_problems` y `reserve_trip`), `etapa5.sql` (cerrar salida, traslados, aplicar y rechazar planes, cierre mensual). Todos se pueden correr más de una vez.
- Código del motor en `src/lib/fleet/`: `engine.ts` (reglas puras), `store.ts` (estado y comandos), `db.ts` (lectura y escritura), `seed.ts` (datos de ejemplo), `supabase.ts`.
- Reservas y urgencias pasan por la función `reserve_trip`. Cerrar salida, traslados de equipos, planes y cierre mensual aplican las reglas en la app y escriben en la base respetando los permisos por rol.
- La fecha de la demo está fija en lunes 7 de diciembre de 2026, 09:00 (`NOW` en `engine.ts`). Para uso real hay que pasarla a la hora actual.
- Pantalla Etapas: estado de avance de la implementación.
