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
| Mis salidas (iniciar y cerrar) | Sí, de cualquier veterinario | No (no inicia ni cierra salidas) | Solo las suyas (dueño de la salida) |
| Vehículos y costos | Edita y ve costos | Solo mira | Solo mira |
| Mantenimientos | Sí (solo administración) | No | No |
| Equipos (estado y traslados) | Sí | Sí (traslados) | Solo mira |
| Establecimientos y caminos | Sí | Alta y edición; lluvias | Solo mira |
| Planes (propuestas de reprogramación) | Crea, aprueba y rechaza | Aprueba y rechaza | Solo mira |
| Excepciones | Resuelve | Resuelve | Solo mira |
| Cierre mensual y ajustes (cargar y resolver) | Sí | No | No |
| Historial | Ve todo | Ve todo | Ve todo |

Iniciar y cerrar una salida lo hacen el veterinario dueño de esa salida y Administración; Mostrador no. La base lo exige (`start_trip` y `close_trip`) y la pantalla Mis salidas muestra lo mismo.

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

**Cierre mensual.** Administración cierra el mes; después de eso, una salida de un mes cerrado solo se corrige con ajustes. Administración carga un ajuste (cierre, vehículo, monto y motivo obligatorio) en la pantalla Cierre mensual: queda **pendiente**, vinculado al cierre, con su comando y su evento, sin tocar nada del mes cerrado. Hasta que se aplica o se rechaza no suma. El costo por vehículo del mes cerrado suma solo los ajustes **aplicados**.

**Planes.** Propuestas de reprogramación masiva. Se simulan antes de aplicar y solo se aplican si la agenda sigue en la revisión en la que se armaron.

**Excepciones.** Salidas con problemas (vehículo en taller, veterinario ausente, etc.). Se resuelve cambiando vehículo o veterinario, manteniendo o reprogramando, siempre con motivo; queda registrado.

**Trazabilidad.** Cada acción guarda un comando (quién, cuándo, con qué datos) y eventos con el antes y el después. Se ven en Historial y Etapas. Repetir el mismo comando no duplica nada.

Valores de ejemplo de la configuración: $1.100 por km, mínimo $25.000, recargo nocturno 30 %, combustible $1.450 por litro, lluvia 48 h, aviso de mantenimiento al 10 %.

## Puesta en marcha

1. **Crear la base gratis.** Entrá a supabase.com, creá una cuenta y un proyecto nuevo (plan Free). Anotá la URL del proyecto y la clave pública (Project Settings > API: *publishable* / *anon*). No uses nunca la clave `service_role`.
2. **Correr los scripts SQL** en Supabase > SQL Editor, pegando cada archivo de `supabase/` y apretando Run, **en este orden**:
   1. `schema.sql` (tablas, permisos por rol y **los usuarios de prueba con su rol**)
   2. `permisos.sql`
   3. `etapa3.sql`
   4. `etapa4.sql`
   5. `etapa5.sql`
   6. `etapa6.sql` (endurece los permisos; escrituras solo por funciones; mes cerrado de solo lectura)
   7. `etapa7.sql` (cierra las escrituras directas que quedaban, ajustes vinculados al cierre, reinicio de la demo)
   8. `seed.sql` (datos de ejemplo: 40 salidas, cierre de noviembre, etc.)
   Todos se pueden correr más de una vez. Si alguna vez volvés a correr `schema.sql`, `permisos.sql` o `etapa6.sql` (recrean permisos viejos), corré `etapa7.sql` de nuevo al final. `etapa6.sql` y `etapa7.sql` verifican los permisos y fallan con un mensaje claro si algo quedó abierto (`etapa7.sql` muestra "etapa7: ninguna tabla pública permite insert, update ni delete directos…").
3. **Los usuarios de prueba ya están creados:** `schema.sql` crea las cinco cuentas de la tabla de arriba, cada una con su rol en `profiles`. No hay que crearlas a mano.
4. **Completar `.env`:** copiá `.env.example` a `.env` y completá `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Las variables `TEST_*` son solo para las pruebas contra la base.
5. **Correr en tu máquina:** `npm install` y `npm run dev`; abrí http://localhost:3100.
6. **Datos de ejemplo:** vienen de `seed.sql` (paso 8). El botón **Reiniciar datos de ejemplo** (pie de la página, solo Administración) borra lo cargado y vuelve a cargar la demo; pide confirmación.

**URL de previsualización:** https://veterinaria-rural.webapp-project.com

## Pruebas

`npm test` corre todo con Vitest.

- **Motor de reglas** (`tests/engine.test.ts`): reloj fijo (7/12/2026 09:00) y datos sintéticos. Caso de aceptación (Camioneta 3 en taller, lluvia ayer, inseminación a 60 km de tierra con Ecógrafo A: Camioneta 2 rechazada por pasar su service, Utilitario por no entrar a tierra, se elige la Camioneta 1), urgencia de parto que desplaza la ecografía y no la inseminación, tres controles de cobro (mínimo $25.000, 30 % nocturno de 22 a 6, $1.100 por km) y equipos (no se cargan en dos camionetas a la vez; un traslado fallido mantiene la ubicación).
- **Base de datos** (`tests/db.integration.test.ts`), contra tu Supabase con la clave pública: dos sesiones a la vez por el último recurso, mismo comando repetido, mismo id con otros datos, revisión vieja, **rollback** (un error después de la primera escritura no deja reserva, comando, evento ni cambio de revisión), **traslado de equipos** (un equipo asignado a una salida no se carga en otra camioneta ese día; un traslado fallido conserva su ubicación), **RLS** (ni un veterinario ni Administración insertan, actualizan o borran directo en `closures`, `adjustments`, `trips` ni `trip_billing`) y permisos de las funciones.
  - Necesitan en `.env`: `TEST_SUPABASE_URL`, `TEST_SUPABASE_PUBLISHABLE_KEY`, `TEST_VET1_*`, `TEST_VET2_*` (dos veterinarios distintos) y `TEST_ADMIN_*` (la cuenta de Administración), con `etapa7.sql` ya corrida.
  - **Si falta alguna variable, las pruebas se saltean con un aviso en la consola; una prueba salteada no cuenta como aprobada.**
  - Usan dos vehículos propios (`zz-prueba-1` y `zz-prueba-2`, que quedan Fuera de servicio al terminar) y días desde 2040: cada corrida arranca el día siguiente a la última salida de prueba, así que se pueden repetir sin chocar. No cambian el kilometraje de los vehículos de la demo (hay una prueba que lo comprueba). Dejan salidas de prueba en 2040 en adelante (la app no permite borrar).

### Resultados observados

Ejecutado el 2026-12-08 20:23 UTC (`npm test`, contra la base de Supabase real):

```
> nextjs-startum-template-v2@0.0.0 test
> vitest run

 RUN  v4.1.11 /app/user-project

 Test Files  2 passed (2)
      Tests  21 passed (21)
   Start at  20:23:44
   Duration  25.87s (transform 250ms, setup 0ms, import 438ms, tests 25.50s, environment 0ms)
```

## Dónde se cambian los valores

Se editan en la app, pantalla **Cierre mensual** (solo administración), y se guardan en la tabla `config`:

- **Precio por km:** `pricePerKm` (también mínimo, recargo nocturno y combustible).
- **Horas de bloqueo por lluvia:** `rainHours` (48 por defecto).
- **Margen de aviso de mantenimiento:** `warnPct` (10 % por defecto).

Los valores iniciales están en `src/lib/fleet/seed.ts` (`defaultConfig`) y en la fila inicial de `schema.sql`. Las salidas ya cerradas conservan los valores con que se cerraron.

## Para el equipo técnico

- Next.js, con la base y el ingreso en Supabase. La clave pública y la URL están configuradas como secretos del proyecto.
- Scripts SQL en `supabase/`, en este orden: `schema.sql` (tablas y permisos por rol), `permisos.sql`, `etapa3.sql` (permisos de mostrador y revisión), `etapa4.sql` (funciones `trip_problems` y `reserve_trip`), `etapa5.sql` (cerrar salida, traslados, aplicar y rechazar planes, cierre mensual), `etapa6.sql` (permisos endurecidos y funciones para el resto de las escrituras), `etapa7.sql` (sin escrituras directas en ninguna tabla, ajustes del cierre, reinicio de la demo) y `seed.sql` (datos de ejemplo con ids fijos). Todos se pueden correr más de una vez.
- Código del motor en `src/lib/fleet/`: `engine.ts` (reglas puras), `store.ts` (estado y comandos), `db.ts` (lectura y escritura), `seed.ts` (datos de ejemplo del motor y de las pruebas del motor; la carga en la base la hace `supabase/seed.sql`), `supabase.ts`.
- Toda escritura pasa por funciones de la base (`security definer`, con rol validado en el servidor, comando con id y hash, evento y revisión en la misma operación). La app no escribe tablas directo: ninguna tabla pública da permiso de insert, update ni delete a usuarios logueados ni anónimos (ni a Administración). Administración lee todo y escribe solo con las funciones. Un disparador rechaza cualquier cambio en salidas o facturación de un mes cerrado; otros rechazan update y delete en `closures` y `maintenance_logs`, y delete en `adjustments`.
- La fecha de la demo está fija en lunes 7 de diciembre de 2026, 09:00 (`NOW` en `engine.ts`). Para uso real hay que pasarla a la hora actual.
- Pantalla Etapas: estado de avance de la implementación.

## Especificación de dominio

**Entidades y relaciones**
- `profiles` (usuario con rol admin, mostrador o vet) · `vehicles` (con `vehicle_costs`, solo Administración) · `maintenances` (qué vence y cuándo) y `maintenance_logs` (lo hecho, con costo) · `equipment` y `equipment_transfers` · `establishments` (partido, km, tipo de camino, productor) · `task_types` (horas, equipos que pide, prioridad).
- `trips` (salida): un veterinario, un establecimiento, una tarea, un vehículo (o ninguno si está Pedida o En revisión) y una lista de equipos. `trip_billing`: una fila por salida cerrada, con km, cobro, costo y las tarifas congeladas.
- `closures` (un mes cerrado) y `adjustments` (movimientos vinculados a un cierre y a un vehículo). `rains` y `absences` condicionan caminos y veterinarios.
- `commands` (cada orden: quién, con qué datos, aplicada o rechazada, revisión resultante), `domain_events` (el antes y el después de cada cambio) y `proposals` (planes de reprogramación). `config` guarda las tarifas y la **revisión** de la agenda (sube 1 con cada cambio aplicado).

**Estados de una salida y transiciones válidas**

| Desde | Hacia | Quién / cuándo |
|---|---|---|
| — | Confirmada | Reservar con vehículo y equipos aptos |
| — | Pedida | Reservar sin vehículo (queda esperando) |
| Confirmada | En curso | Iniciar: veterinario dueño o Administración |
| En curso | Cerrada | Cerrar con km reales: veterinario dueño o Administración |
| Confirmada | Reprogramada | Desplazada por una urgencia de prioridad 1 |
| Confirmada | En revisión | El vehículo dejó de ser apto (taller, service vencido) |
| Reprogramada / En revisión / Pedida | Confirmada | Reasignar con vehículo apto (excepciones, planes) |

Todo lo demás se rechaza. Una salida de un mes cerrado no admite ningún cambio. Ajuste: pendiente → aplicado o rechazado (una sola vez).

**Unidades y reglas de cálculo**
- Distancia en km (ida y vuelta = 2 × km del establecimiento); velocidades configurables (asfalto 60 km/h, ripio y tierra 30 km/h); horas de trabajo según la tarea; dinero en pesos argentinos sin decimales (se redondea el cobro y cada costo).
- Duración de la salida = 2 × km ÷ velocidad + horas de la tarea.
- **Cobro del traslado** = máx(km reales × precio por km, mínimo); si la salida es una urgencia y empieza entre las 22 y las 6, × (1 + recargo nocturno). Con los valores de ejemplo: $1.100 por km, mínimo $25.000, recargo 30 %.
- **Costo de la salida** = combustible (km × consumo cada 100 km ÷ 100 × precio del litro) + costo fijo (costo diario del vehículo × duración ÷ 24).
- **Costo por vehículo del mes** = costos de sus salidas cerradas + mantenimientos hechos en el mes + ajustes aplicados al cierre. $/km = costo total ÷ km.
- Al cerrar una salida se congelan tarifas y costos: cambiar la configuración después no altera lo cerrado.

**«Vehículo y equipo clínico habilitados»** significa que, para ese horario, se cumple todo esto a la vez: el vehículo está Disponible; no tiene mantenimientos vencidos (por km o por fecha) ni los vence con los km de esta salida (service, cubiertas, frenos); entra al camino (el 4x2 no entra a tierra si llovió en ese partido dentro de las horas de bloqueo); no está en otra salida que se solape; los equipos elegidos son exactamente los que pide la tarea, están Aptos, no están en otra salida que se solape y el cepo solo viaja en 4x4.

**Por qué la operación se confirma o se rechaza completa.** Reservar, desplazar salidas, cerrar o aplicar un plan toca varias tablas (salida, comando, eventos, revisión). Cada operación es una sola función de la base, dentro de una transacción: o se guarda todo o no se guarda nada. Así, dos personas pidiendo lo último disponible no generan duplicados, un error a mitad de camino no deja una reserva sin comando ni un evento sin salida, y el historial siempre cuenta lo que realmente pasó. Un rechazo queda registrado como comando rechazado, sin tocar nada más.

## Recorrido de demostración por etapas

(Las etapas son las de la pantalla **Etapas**; la 7 es la última entrega.)

1. **Etapa 1 – Parte visual.** Ingresá como mostrador y recorré inicio, panel y calendario (semana por vehículo). Nueva salida: inseminación a tiempo fijo en un establecimiento de tierra a 60 km; la app muestra, vehículo por vehículo, por qué sí o por qué no, y propone el apto.
2. **Etapa 2 – Modelo y motor de reglas.** Urgencias: una urgencia de parto sin vehículo libre muestra qué salidas se desplazan y pide confirmar. Las desplazadas quedan En revisión. Cierre mensual: los tres casos de control del cobro.
3. **Etapa 3 – Base y permisos.** Ingresá con cada cuenta de prueba: mostrador no ve costos; cada veterinario ve solo la facturación de sus salidas.
4. **Etapa 4 – Operaciones atómicas.** Dos sesiones reservando lo último disponible: una confirma y la otra recibe un rechazo claro. Repetir el mismo comando no duplica (ver Historial).
5. **Etapa 5 – Flujo completo y conciliación.** Como veterinario: Mis salidas, iniciar y cerrar con km reales. Equipos: trasladar un equipo ya asignado ese día a otra camioneta falla y conserva su lugar. Planes: simular y aplicar o rechazar. Como Administración: Cierre mensual de noviembre (cerrado en la demo): costo por vehículo, cobro por productor, conciliación y CSV (ver la conciliación manual más abajo).
6. **Etapa 6 – Pruebas y permisos.** `npm test`; una salida de un mes cerrado no se puede tocar ni siquiera con Administración.
7. **Etapa 7 – Ajustes y reinicio.** Como Administración, en Cierre mensual (noviembre) cargá un ajuste con motivo: queda pendiente y no cambia el mes. Aplicalo: recién ahí suma al costo del vehículo. **Reiniciar datos de ejemplo** vuelve a la demo.

## Decisiones de diseño

- **Todo en la base.** Las reglas críticas viven en funciones de la base y no en el navegador: aunque alguien manipule la pantalla, la base no deja pasar nada inválido. El motor del navegador (`engine.ts`) solo sirve para mostrar el porqué y simular.
- **Escrituras solo por funciones** (`security definer`, rol validado en el servidor). Ninguna tabla pública admite escritura directa; ni siquiera Administración.
- **Comando + hash + revisión esperada.** Cada orden tiene un id; repetirla da el mismo resultado y reusar el id con otros datos se rechaza. La revisión esperada evita pisar una agenda que cambió.
- **Historial que no se reescribe.** Los cierres y los mantenimientos hechos no se modifican ni se borran; un mes cerrado se corrige con ajustes vinculados, nunca editando.
- **Tarifas congeladas** en cada salida cerrada.
- **Mobile-first**, una columna, botones grandes, líneas finas.
- **Datos de ejemplo** con ids fijos en `seed.sql`, repetibles sin duplicar.

## Limitaciones de la demo

- El reloj está fijo en el lunes 7/12/2026 09:00 (`NOW` en `engine.ts`); para uso real hay que pasarlo a la hora actual.
- Los datos son sintéticos; ningún dato sanitario es real. Las cuentas de prueba tienen claves públicas en este README: cambialas antes de un uso real.
- Las salidas Cerradas de la demo no tienen un evento por cada cierre (se cargan ya cerradas); los eventos por salida existen para las que se cierran desde la app.
- **Reiniciar datos de ejemplo** no restaura el kilometraje, el estado ni los vencimientos de los vehículos (solo salidas, cierres, ajustes, lluvias, ausencias, comandos, eventos, planes y mantenimientos hechos).
- La función antigua `load_demo_data` (recibe los datos desde la pantalla) sigue en la base pero la app ya no la usa.
- No hay avisos por e-mail ni WhatsApp, ni contacto con clientes.
- Las pruebas de base dejan salidas de prueba en 2040 y dos vehículos de prueba (Fuera de servicio).
- Las pruebas contra Supabase real las corrés vos: ver "Resultados observados".

## Conciliación manual de un caso completo

Objetivo: reconstruir los totales desde los eventos y compararlos con la ficha de la salida, el resumen mensual y el CSV.

**Caso (mes abierto, diciembre).** Con Mis salidas, como el Dr. Ferreyra, iniciá y cerrá la salida **S-029** (Campo 6, 14 km de ripio, Camioneta 1, visita sanitaria de 3 h) con **30 km reales**, 3,3 litros y $4.785 de combustible. Valores esperados, a mano:
- Cobro: máx(30 × 1.100 = 33.000; 25.000) = **$33.000** (no es urgencia nocturna).
- Combustible: 30 × 11 ÷ 100 × 1.450 = **$4.785**.
- Duración: 2 × 14 ÷ 30 + 3 = 3,93 h → costo fijo: 38.000 × 3,93 ÷ 24 = **$6.228**.
- Costo de la salida: 4.785 + 6.228 = **$11.013**. Kilometraje de la Camioneta 1: 142.000 + 30.

**Pasos**
1. En **Historial**, buscá el evento de la salida: debe decir «En curso → Cerrada: +30 km al vehículo; traslado 33000». Esos son los km y el cobro que lleva el evento.
2. En la **tarjeta de la salida** (Mis salidas), comparar km, cobro y costo con lo calculado.
3. En **Cierre mensual → Diciembre**: la fila de la Camioneta 1 debe incluir 30 km y los $11.013; el cobro por productor del «Productor 6» debe incluir $33.000.
4. **Exportar CSV**: la fila S-029 debe tener km 30, cobro 33000, costo 11013; la fila TOTAL debe coincidir con la suma de las filas.
5. La tarjeta **Conciliación** compara cobro por vehículo, por productor y del CSV: deben coincidir.
6. Con Administración, en SQL: `select sum(km), sum(charge), sum(cost) from trip_billing b join trips t on t.id = b.trip_id where t.start_at >= '2026-12-01' and t.start_at < '2027-01-01'` debe dar lo mismo que el resumen.

**Referencia con la demo (noviembre, ya cerrado):** 22 salidas cerradas, 1.658 km, cobro total $1.892.540 y costo de salidas $405.921; mantenimientos del mes $487.000 (62.000 + 185.000 + 240.000). El ajuste pendiente de $12.000 (Camioneta 1) **no** suma hasta aplicarse.

**Diferencias a documentar.** Pegá acá cualquier diferencia que encuentres (qué cifra, en qué pantalla, de cuánto y por qué): _(vacío hasta que lo hagas)_. Diferencias esperables y explicables: el CSV y el resumen no incluyen salidas que no estén Cerradas; los mantenimientos y los ajustes aplicados suman al costo por vehículo pero no al CSV de salidas; las salidas Cerradas cargadas por la demo no tienen evento propio (ver Limitaciones).
