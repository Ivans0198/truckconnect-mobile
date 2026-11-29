# Research: Órdenes y run activo

Decisiones técnicas del plan de [spec.md](./spec.md). Cada una dice qué se
eligió, por qué y qué se descartó. Lo que E1, E4 y E5 ya decidieron se reusa y
no se repite: el cliente tipado con su middleware de sesión, el refresco por
foco con `focusManager`, el formateador de Melbourne de `src/format/time.ts`,
la regla de aceptar (`evaluateOrderAcceptance`) y los mocks del dev build
como handlers planos (`src/mocks/`).

## R1. Dos lecturas para las órdenes de Home

- **Decision**: Home combina dos queries de `GET /orders`:
  - `["orders", "today"]`: `from` = inicio del día en Melbourne, `to` = fin del
    día, `sort: "pickupWindowStart"`, `page: 1`, `limit: 100`.
  - `["orders", "in-progress"]`: `status: "in_progress"`, `page: 1`,
    `limit: 100`, sin fechas.

  Una función pura (`buildTodayList`) las une sin repetir ids y ordena por
  `pickupWindowStart`. El detalle usa `["orders", id]` con `GET /orders/{id}`.

- **Rationale**: la spec pide las órdenes con pickup hoy más cualquier orden en
  curso, aunque su pickup haya sido ayer (edge case "Órdenes de otros días").
  El alias `in_progress` del contrato cubre de ACCEPTED a AT_DELIVERY. Con cinco
  conductores y pocas órdenes por día, 100 por página alcanza; si `total` pasa
  de `limit`, la query lanza un error con nombre en vez de mostrar una lista
  cortada (mismo criterio que E5).
- **Alternatives considered**: una sola query sin fechas y filtrar en la app.
  Se descartó porque trae el historial completo del conductor.

## R2. El ciclo del conductor como tabla pura

- **Decision**: `src/orders/lifecycle.ts` define los pasos como datos:
  `TRIP_STEPS = ["EN_ROUTE_PICKUP", "AT_PICKUP", "LOADING", "IN_TRANSIT",
"AT_DELIVERY"]`. Para cada estado da el siguiente (`nextStatusOf`), el texto
  del botón ("Arrived at Pickup", "Start Loading", "Depart to Delivery",
  "Arrived at Delivery", "Complete delivery"), la parada que toca (pickup o
  entrega) y el texto del estado ("En route to pickup"...). ACCEPTED tiene
  como siguiente EN_ROUTE_PICKUP con el texto "Start trip to pickup" (el caso
  en que "Accept & Start" aceptó pero no pudo arrancar).
- **Rationale**: la tabla se prueba sola, la leen la orden activa, Home y la
  cola, y no hay un `switch` repetido en cada pantalla.
- **Alternatives considered**: derivar el siguiente paso de los `events`. Se
  descartó: el estado actual alcanza y es lo que valida el back.

## R3. "Accept & Start" como secuencia reanudable

- **Decision**: una función `acceptAndStart` hace hasta tres pasos en orden:
  `POST /fatigue/start-day` (solo si el estado de fatiga es `off_duty`),
  `POST /orders/{id}/accept` (solo si la orden está ASSIGNED) y
  `POST /orders/{id}/status` con `EN_ROUTE_PICKUP` (solo si está ACCEPTED). Cada
  paso mira el estado real antes de correr, así que reintentar después de una
  falla sigue desde el paso que falló (FR-012). Devuelve una unión
  `AcceptOutcome` (`started` | `failed` con el paso y el motivo).
- **Rationale**: la aclaración 2 pide que, si el inicio del día sale bien y
  la aceptación falla, el reintento solo acepte. Decidir cada paso desde el
  estado real es idempotente sin guardar nada.
- **Sin red**: antes del primer paso, si `onlineManager` dice que no hay red,
  la función falla con `offline` y no llama a nada (FR-014). La aceptación no
  pasa por la cola (R6).
- **Alternatives considered**: encolar la aceptación. Se descartó en la spec
  (FR-014): el back valida la asignación y la regla de aceptar en el momento.

## R4. Rutas: Home se vuelve un Stack para que la orden activa tenga barra

- **Decision**:
  - `app/(tabs)/index.tsx` pasa a `app/(tabs)/(home)/index.tsx` con un
    `_layout.tsx` de Stack. La orden activa vive en
    `app/(tabs)/(home)/active/[id].tsx`, dentro de la pestaña Home: el mockup
    `03` la dibuja con la barra de pestañas y Home marcada.
  - El detalle (`11`, sin barra) es `app/orders/[id]/index.tsx` en el Stack
    raíz protegido. El motivo de rechazo es un modal,
    `app/orders/[id]/reject.tsx`.
  - "Complete delivery" lleva a `app/orders/[id]/pod.tsx`, una pantalla mínima
    que E3 reemplaza (FR-017).
  - La barra propia (`src/navigation/tab-bar.tsx`) mapea el ícono de `(home)`
    en vez de `index`.
- **Rationale**: es la única forma de tener la barra en la orden activa sin
  dibujar una segunda barra a mano. Ver [contracts/routes.md](./contracts/routes.md).
- **Alternatives considered**: la orden activa en el Stack raíz, sin barra. Se
  descartó porque contradice el mockup. Una pestaña oculta con `href: null`:
  se descartó porque la barra propia la tendría que filtrar, y "volver" no
  regresaría a Home.

## R5. Saber si hay red: `expo-network` conectado a `onlineManager`

- **Decision**: `src/api/network.ts` conecta `expo-network`
  (`addNetworkStateListener`) con `onlineManager` de TanStack Query, igual que
  `connectAppFocus` hace con el foco. La cola, "Accept & Start" y el tracking
  leen `onlineManager.isOnline()`.
- **Rationale**: React Native no tiene `navigator.onLine`. Sin esto, Query no
  pausa ni reintenta al volver la red, y la cola no sabe cuándo drenar.
  `expo-network` es un módulo de Expo, versionado con el SDK, y funciona en web.
- **Dependencia nueva**: `expo-network`, para saber cuándo vuelve la red y
  drenar la cola (US4).
- **Alternatives considered**: `@react-native-community/netinfo`. Funciona
  igual, pero es una dependencia comunitaria cuando hay una de Expo.

## R6. La cola offline: una sola, genérica, guardada en un archivo

- **Decision**: `src/offline/` tiene la cola de toda la app.
  - Cada elemento es una unión discriminada `QueuedAction` por `kind`. E2 trae
    `kind: "order-status"`; E3 y E6 suman los suyos (FR-025). Ver
    [contracts/offline-queue.md](./contracts/offline-queue.md).
  - El estado vive en un store de Zustand con `persist`. El almacenamiento es
    un archivo JSON en el directorio de documentos de la app, escrito con
    `expo-file-system` (ya instalado). En web, `localStorage` (archivo
    `.web.ts`).
  - Un drenador (`drainQueue`) manda los elementos de a uno, en orden, solo los
    del conductor de la sesión. Corre al encolar, al volver la red
    (`onlineManager`), al volver la app al frente y en un reintento con espera
    creciente (`QUEUE_RETRY_BASE_MS = 5_000`, tope `QUEUE_RETRY_MAX_MS =
120_000`).
  - Clasificación de respuestas (función pura `classifyResult`): 2xx →
    `done`; sin red, 5xx o 429 → `retry`; 401 → `retry` (el middleware ya
    renueva la sesión; si la sesión termina, el drenado se detiene); otro 4xx →
    `rejected`.
  - Ante `rejected`, el drenador pide `GET /orders/{id}`: si el estado real ya
    es el pedido o uno posterior en el ciclo, el cambio se da por hecho sin aviso
    (edge case "Paso repetido"). Si no, saca ese cambio y los siguientes de la
    misma orden y deja un aviso para la pantalla (FR-022).
- **Rationale**: el plan maestro pide una sola cola persistida para estados,
  POD e incidentes, con los archivos en el sistema de archivos de la app. Un
  archivo JSON alcanza para decenas de elementos por día. Zustand ya está en el
  proyecto y su `persist` acepta un almacenamiento propio.
- **Lo que no se copia**: la cola guarda las acciones del conductor, no datos
  del servidor. El estado que se muestra se deriva: `applyPendingChanges(order,
pending)` toma la orden de Query y le aplica el último cambio pendiente
  (FR-023). La regla "server state no se copia a un store" se cumple.
- **La hora del paso**: el contrato no acepta la hora del evento en
  `POST /orders/{id}/status`. Mientras el cambio está pendiente,
  `applyPendingChanges` expone `createdAt` como hora del toque y "Today's
  progress" la muestra con la marca de pendiente (FR-023a). Después de
  sincronizar se ve la hora del back, que es la de llegada. Mandar la hora en
  un campo inventado se descartó: el contrato manda (hueco 6 del plan maestro).
- **Alternatives considered**: `@react-native-async-storage/async-storage`:
  sería otra dependencia nativa para lo mismo que ya hace `expo-file-system`.
  `expo-sqlite`: demasiado para una lista corta. Las mutaciones pausadas de
  TanStack Query con `persistQueryClient`: no garantizan el orden entre
  órdenes, no se pueden leer como "N pendientes" y no sirven para archivos de
  POD.

## R7. El conductor de la cola y el logout

- **Decision**: cada elemento guarda el `driverId` de la cuenta de E1
  (`useCurrentAccount`). El drenador solo manda los del conductor de la sesión
  actual. "Log out" de E1 cuenta los pendientes del conductor y, si hay, el
  diálogo de confirmación lo dice ("2 changes haven't synced yet...")
  (FR-024). Los elementos no se borran al cerrar sesión: si vuelve a entrar el
  mismo conductor, se mandan.
- **Rationale**: borrar la cola al cerrar sesión pierde cambios, y mandarlos
  con otra sesión los atribuye a otro conductor.

## R8. GPS en background: `expo-location` + `expo-task-manager`

- **Decision**: `src/tracking/`:
  - `location-task.ts` define la tarea con `TaskManager.defineTask` y se
    importa desde `index.js`, antes del router, como exige la tarea en
    segundo plano.
  - `startTracking(order)` llama a `Location.startLocationUpdatesAsync` con
    `accuracy: Balanced` y `foregroundService` (título "TruckConnect tracking",
    cuerpo con el número de orden: FR-027). `stopTracking()` llama a
    `stopLocationUpdatesAsync` y borra la posición pendiente.
  - Dos modos (`TRACKING_MODES`): `moving` (`timeInterval` 15 s,
    `distanceInterval` 50 m) y `stationary` (`timeInterval` 2 min). Una función
    pura `trackingModeFor(recentFixes, now)` pasa a `stationary` si todas las
    posiciones de los últimos 5 minutos están a menos de `STATIONARY_RADIUS_M`
    (50 m) de la primera, y vuelve a `moving` con la primera que sale de ese
    radio. Cambiar de modo reinicia las actualizaciones con las opciones
    nuevas (FR-029).
  - La tarea recibe `locations[]`: `pickLatestFix` elige la de `timestamp`
    mayor y descarta el resto (aclaración 1, FR-028). Si hay red, la manda
    con `POST /tracking/location`; si no, o si falla, la guarda como "posición
    pendiente" (un solo valor, reemplazado por cada nueva). La pendiente se
    manda al volver la red o con la próxima entrega.
- **Batería**: `expo-battery` da `batteryLevel` (0 a 1, se manda como 0 a
  100). Si no está disponible (web, emulador), el campo no va.
- **Dependencias nuevas**: `expo-location` (seguimiento en segundo plano y
  permisos, US5), `expo-task-manager` (la tarea que recibe posiciones con la
  app cerrada, US5) y `expo-battery` (el nivel de batería de cada posición,
  US5). Las tres con `pnpm exec expo install`; `expo-location` va como config
  plugin en `app.json` con los textos de permiso y
  `isAndroidBackgroundLocationEnabled` + `isAndroidForegroundServiceEnabled`.
  Hace falta un dev build nuevo.
- **Rationale**: es el stack que fija `CLAUDE_MOBILE.md`.
- **Riesgo**: la tarea corre a veces sin la app en primer plano. Usa el mismo
  cliente `api` con el token de `expo-secure-store`, que en Android se puede
  leer desde la tarea. Lo prueba la verificación en dispositivo del plan
  maestro, no jest.
- **Alternatives considered**: mandar todas las posiciones de un lote. La
  aclaración 1 lo descartó.

## R9. Cuándo arranca y cuándo para el seguimiento

- **Decision**: un hook `useTrackingSync()` montado en el layout de las
  pestañas compara la orden en curso (R1, con los cambios pendientes
  aplicados) con lo que está corriendo:
  - hay orden en curso y el seguimiento no corre, con permiso → arranca
    (FR-031, US5 escenario 9);
  - no hay orden en curso y corre → para (la orden pasó a DELIVERED o
    CANCELLED, FR-026);
  - `endSession` de E1 llama a `stopTracking()` antes de borrar la sesión.

  "Accept & Start" arranca el seguimiento apenas la orden queda en
  EN_ROUTE_PICKUP, sin esperar al hook.

- **Rationale**: un solo lugar decide si el seguimiento debe correr, a partir
  del estado real. Cubre reaperturas, cancelaciones de la oficina y entregas de
  E3 sin que cada pantalla se acuerde de parar.

## R10. Permisos en contexto

- **Decision**: al tocar "Accept & Start", si el permiso de ubicación está
  `undetermined`, la app muestra primero una pantalla propia
  (`LocationRationale`, en el mismo detalle) que explica por qué. "Continue"
  pide el permiso de primer plano y después el de segundo plano (en Android 11+
  el segundo lleva a los ajustes). Haya o no permiso, la secuencia de R3
  sigue (FR-030). Con el permiso negado, la orden activa muestra "Location
  isn't being shared" y "Open settings" (`Linking.openSettings()`).
- **La fila "Background location"**: `src/profile/preferences.tsx` lee
  `Location.getBackgroundPermissionsAsync()` al montar y al volver la app al
  frente (`AppState`), muestra "On" u "Off" y al tocarla abre
  `Linking.openSettings()` (aclaración 4, FR-032).
- **Web**: `src/tracking/permissions.web.ts` responde "unavailable"; la fila
  dice "Off" y la orden activa no muestra el aviso de permiso.

## R11. Navegar y llamar con `Linking`

- **Decision**: `openNavigation(stop)` abre
  `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>` con
  `Linking.openURL`. En Android, esa URL abre Google Maps o deja elegir Waze,
  sin código por plataforma. `callContact(phone)` abre `tel:<phone>`.
- **Rationale**: no hace falta dependencia y funciona en web (abre la pestaña
  de Maps), así que Playwright no necesita stub.
- **Alternatives considered**: el esquema `geo:`, que en web no hace nada.

## R12. La vista previa de la ruta con `react-native-svg`

- **Decision**: `RoutePreview` dibuja la grilla, la línea y los dos marcadores
  del mockup `11` con `react-native-svg` (ya instalado), proyectando las
  coordenadas de pickup y entrega a la caja con una función pura
  (`projectRoute`). Muestra "Total distance" con `estimatedDistanceKm` si
  existe; "Est. duration" no se dibuja (Assumptions de la spec).
- **Rationale**: la spec decide un esquema sin mapa real.

## R13. ETA en la orden activa

- **Decision**: `["orders", id, "eta"]` con `GET /tracking/order/{id}/eta`,
  refrescado cada `ETA_REFRESH_MS = 60_000` mientras la pantalla está enfocada
  y la orden va hacia una parada (EN_ROUTE_PICKUP o IN_TRANSIT). El contrato
  dice "null if untrackable": el fetcher devuelve `null` en ese caso y la
  tarjeta muestra solo estado y destino (FR-018). Un error del ETA no tapa la
  pantalla: la tarjeta simplemente no muestra minutos.

## R14. Dinero, ventanas y cuenta regresiva

- **Decision**: `src/format/money.ts` con `formatAud(cents)` ("$336.00"), un
  `Intl.NumberFormat("en-AU", { currency: "AUD" })` compartido. En
  `src/format/time.ts` se suman `formatTimeWindow(start, end)` ("9:00–10:00
  AM") y `formatCountdown(minutes)` ("18 min", "1h 5m"). La cuenta regresiva
  del detalle usa `useNow` de E4.
- **Rationale**: el perfil pide un solo formateador para dinero y hora, en el
  borde de la presentación.

## R15. Motivos de rechazo

- **Decision**: `REJECT_REASONS` en `src/orders/reject-reasons.ts` con los
  cuatro textos de la aclaración 5. `validateRejectReason` (pura) acepta un
  motivo de la lista o un texto de "Other" recortado de 3 a 500 caracteres
  (`REJECT_REASON_MIN`, `REJECT_REASON_MAX`, los límites de `RejectOrderDto`).
  El modal usa botones propios de ≥60 de alto, no un `Picker`: son cuatro
  opciones visibles de un toque.

## R16. Mocks del dev build y de las pruebas

- **Decision**:
  - jest: `src/test/order-fixtures.ts` con órdenes en cada estado y handlers
    felices en `src/test/server.ts` para `GET /orders`, `GET /orders/{id}`,
    `GET /tracking/order/{id}/eta`. Los `POST` se agregan en cada test que los
    usa.
  - Dev build: `src/mocks/dev-orders-handlers.ts`, handlers planos con estado en
    memoria (aceptar, rechazar, avanzar, ETA, tracking), sumados a
    `startDevMocks`. Así los flujos de Maestro corren sin back.
  - Playwright: `page.route` en los mismos paths, con los fixtures del test
    user.
- **Rationale**: es el patrón de E1 y E5.

## R17. Maestro

- **Decision**: tres flujos nuevos, uno por historia nativa.
  - `.maestro/order-accept.yaml` (US2): abrir una orden, "Accept & Start", la
    explicación previa y el diálogo de permiso de ubicación, y llegar a la
    orden activa.
  - `.maestro/offline-queue.yaml` (US4): `setAirplaneMode: enabled`, avanzar
    un paso, ver "Pending sync", `setAirplaneMode: disabled` y ver desaparecer
    el aviso.
  - `.maestro/orders-run.yaml` (US5): Start Day, aceptar, la franja
    "TruckConnect tracking" y avanzar hasta "Complete delivery".

  Su primera aserción es un texto propio de la pantalla. El PR de US2, US4 y
  US5 pide que una persona corra `pnpm e2e:android`.

## R18. La regla del perfil "send them as a batch"

- **Decision**: el perfil dice que las posiciones en lote se mandan como lote.
  La aclaración 1 de la spec decidió mandar solo la más reciente, porque el
  contrato no tiene endpoint de lotes ni acepta la hora de captura (hueco 1).
  La regla es blanda (sin "mandatory") y el desvío queda en Complexity Tracking
  del plan. La parte que sí se cumple: tolerar lotes e intervalos
  irregulares, y parar al terminar la orden.
