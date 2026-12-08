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

## Puesta en marcha

1. **Crear la base gratis.** Entrá a supabase.com, creá una cuenta y un proyecto nuevo (plan Free). Anotá la URL del proyecto y la clave pública (Project Settings > API: *publishable* / *anon*). No uses nunca la clave `service_role`.
2. **Correr los scripts SQL** en Supabase > SQL Editor, pegando cada archivo de `supabase/` y apretando Run, **en este orden**:
   1. `schema.sql`
   2. `permisos.sql`
   3. `etapa3.sql`
   4. `etapa4.sql`
   5. `etapa5.sql`
   6. `etapa6.sql` (endurece los permisos: las escrituras solo por funciones; cierra la grieta de las salidas de meses cerrados)
   Todos se pueden correr más de una vez. Si alguna vez volvés a correr `schema.sql` o `permisos.sql`, corré `etapa6.sql` de nuevo al final. Al terminar, `etapa6.sql` verifica los permisos y muestra "etapa6: permisos verificados." (si algo está mal, falla con un mensaje).
3. **Crear los usuarios** en Authentication > Users (las cuentas de prueba de arriba) y asignarles su rol en la tabla `profiles`.
4. **Completar `.env`:** copiá `.env.example` a `.env` y completá `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Las variables `TEST_*` son solo para las pruebas contra la base.
5. **Correr en tu máquina:** `npm install` y `npm run dev`; abrí http://localhost:3100.
6. **Datos de ejemplo:** con la cuenta de administración, el botón de cargar datos de ejemplo (solo funciona si todavía no hay salidas).

## Pruebas

`npm test` corre todo con Vitest.

- **Motor de reglas** (`tests/engine.test.ts`): reloj fijo (7/12/2026 09:00) y datos sintéticos. Caso de aceptación (Camioneta 3 en taller, lluvia ayer, inseminación a 60 km de tierra con Ecógrafo A: Camioneta 2 rechazada por pasar su service, Utilitario por no entrar a tierra, se elige la Camioneta 1), urgencia de parto que desplaza la ecografía y no la inseminación, tres controles de cobro (mínimo $25.000, 30 % nocturno de 22 a 6, $1.100 por km) y equipos (no se cargan en dos camionetas a la vez; un traslado fallido mantiene la ubicación). **Resultado observado: 12 de 12 aprobadas.**
- **Base de datos** (`tests/db.integration.test.ts`): dos sesiones a la vez por el último recurso, mismo comando repetido, mismo id con otros datos, revisión vieja y permisos con dos veterinarias (cada una cierra solo lo suyo; nadie inserta ni modifica salidas o facturación directo). Necesitan en `.env` las variables `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY` y las cuentas `TEST_VET1_*` y `TEST_VET2_*` (dos veterinarios distintos), con `etapa6.sql` ya corrida. Dejan unas pocas salidas de prueba en un mes de 2028. **Resultado observado: NO SE CORRIERON (5 omitidas)**, porque en este entorno no hay acceso a tu proyecto de Supabase ni sus credenciales. Las mismas comprobaciones se hicieron a mano sobre una base Postgres local de laboratorio (no es Supabase): permisos, repetición de comandos, mes cerrado y funciones nuevas funcionaron; la concurrencia real entre dos sesiones y la revisión vieja no se probaron ahí.

## Dónde se cambian los valores

Se editan en la app, pantalla **Cierre mensual** (solo administración), y se guardan en la tabla `config`:

- **Precio por km:** `pricePerKm` (también mínimo, recargo nocturno y combustible).
- **Horas de bloqueo por lluvia:** `rainHours` (48 por defecto).
- **Margen de aviso de mantenimiento:** `warnPct` (10 % por defecto).

Los valores iniciales están en `src/lib/fleet/seed.ts` (`defaultConfig`) y en la fila inicial de `schema.sql`. Las salidas ya cerradas conservan los valores con que se cerraron.

## Para el equipo técnico

- Next.js, con la base y el ingreso en Supabase. La clave pública y la URL están configuradas como secretos del proyecto.
- Scripts SQL en `supabase/`, en este orden: `schema.sql` (tablas y permisos por rol), `permisos.sql`, `etapa3.sql` (permisos de mostrador y revisión), `etapa4.sql` (funciones `trip_problems` y `reserve_trip`), `etapa5.sql` (cerrar salida, traslados, aplicar y rechazar planes, cierre mensual), `etapa6.sql` (permisos endurecidos y funciones para el resto de las escrituras). Todos se pueden correr más de una vez.
- Código del motor en `src/lib/fleet/`: `engine.ts` (reglas puras), `store.ts` (estado y comandos), `db.ts` (lectura y escritura), `seed.ts` (datos de ejemplo), `supabase.ts`.
- Toda escritura pasa por funciones de la base (`security definer`, con rol validado en el servidor, comando con id y hash, evento y revisión en la misma operación). La app no escribe tablas directo; salidas, facturación, comandos, eventos, traslados y propuestas ni siquiera tienen permiso de escritura directa. Un disparador rechaza cualquier cambio en salidas o facturación de un mes cerrado.
- La fecha de la demo está fija en lunes 7 de diciembre de 2026, 09:00 (`NOW` en `engine.ts`). Para uso real hay que pasarla a la hora actual.
- Pantalla Etapas: estado de avance de la implementación.
