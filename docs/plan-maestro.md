# Plan maestro: TruckConnect Driver (mobile)

Fuentes: `docs/CLAUDE_MOBILE.md` (producto y reglas), `docs/PROMPT_MOBILE.md`
(pantallas), `docs/driver-incidents-mobile-requirement.md` (incidentes) y
`docs/openapi.json` (el contrato). Cada épica tiene su spec en
`specs/<N>-<nombre>/`; la columna se llena cuando la spec existe.

## Punto de partida

El bootstrap ya dejó el esqueleto: Expo SDK 58 con dev build, Expo Router,
TanStack Query, `openapi-fetch` con tipos generados, tokens del tema, jest +
msw, Playwright sobre Expo web y Maestro. Del "Scaffolding" de
`PROMPT_MOBILE.md` falta lo nativo (plugins de `expo-location` y
`expo-camera` en `app.json`), Zustand y `expo-secure-store`. Cada pieza entra
con la primera épica que la usa, no como épica propia.

## Épicas

| #   | Épica                               | Alcance                                                                                                                                                                                                                                                                                                                                                      | Tamaño | Depende de | Spec                                 |
| --- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ---------- | ------------------------------------ |
| E1  | Sesión y navegación                 | Login (mockup 09), tokens en secure store, refresh automático, guard de rutas, solo rol DRIVER, `GET /auth/me`, tab bar (Home, Fatigue, Docs, Profile), logout                                                                                                                                                                                               | M      | (ninguna)  | `specs/3-sesion-navegacion/` (#3)    |
| E2  | Órdenes y run activo                | Home/Today (10) con Start Day, detalle de orden (11) con accept/reject y navegación externa, orden activa (03) con avance de estado, cola offline, GPS en background, fila "Background location" en Preferences del perfil (E5 la deja fuera). La cola nace en `src/offline/`; el hueco 1 quedó resuelto mandando solo la posición más reciente de cada lote | L      | E1         | `specs/84-ordenes-run-activo/` (#84) |
| E3  | POD                                 | Foto (15), firma (04), confirmación y upload a R2 (16), POD encolado offline con archivos en disco y estado "pending sync"                                                                                                                                                                                                                                   | M      | E2         | `specs/104-pod/` (#104)              |
| E4  | Fatiga HVNL                         | Pantalla de fatiga (12): ring, stats, break y fin de día, timeline, resumen semanal; bloqueo de "Accept" cuando el conductor excede las horas                                                                                                                                                                                                                | M      | E1         | `specs/26-fatiga-hvnl/` (#26)        |
| E5  | Compliance, perfil y notificaciones | Documentos (13) con renovación por upload y banner en Home, perfil (14) con stats y preferencias, logout, lista de notificaciones in-app                                                                                                                                                                                                                     | M      | E1         | `specs/54-compliance-perfil/` (#54)  |
| E6  | Incidentes                          | Reportar, mis reportes y detalle (sin mockup), evidencia por upload, `reasonOther` condicional, registros redactados por retención                                                                                                                                                                                                                           | M      | E1, E2     | `specs/123-incidentes/` (#123)       |
| E7  | Endurecimiento                      | Estados loading/empty/error parejos en todas las pantallas, auditoría del consumo contra `openapi.json`, accesibilidad (contraste, targets ≥60px, texto ≥16pt, letra del sistema hasta 130%), Fatigue contra el mockup 12 y la prueba e2e lenta del POD                                                                                                      | S      | E2 a E6    | `specs/148-endurecimiento/` (#148)   |
| E8  | Rediseño visual (agregada después del plan, 2026-12-09) | Solo estilo: acento verde en toda la app y tokens nuevos, `design-system.md` al día, mockups 10, 12, 13 y 14 reemplazados por el boceto del dueño. Home, Fatigue, Compliance y Profile toman el estilo del boceto sin agregar ni quitar contenido; el resto de las pantallas cambian solo de color. Sin endpoints nuevos | M      | E7         | `specs/197-rediseno-visual/` (#197)  |

**Traspaso de E5 a E2.** E5 ya dejó tres piezas que E2 usa:

- La regla de aceptar (`evaluateOrderAcceptance`) ya trae los motivos de
  compliance junto a los de fatiga; el texto de cada motivo sale de
  `describeBlockReason` (`src/fatigue/order-acceptance.ts`). El detalle de
  orden solo la consulta.
- Home ya tiene `HomeHeader` (con la campana de notificaciones) y
  `ComplianceBanner`. "Your day" se arma alrededor de ellos.
- El helper de subidas con URL prefirmada vive en `src/uploads/`
  (`uploadWithPresignedUrl`). E3 y E6 lo reutilizan para fotos y evidencia.

**Traspaso de E2 a E3 y E6.** E2 deja la cola offline lista para reusar:

- La cola vive en `src/offline/` y es la única de la app. Su contrato está en
  `specs/84-ordenes-run-activo/contracts/offline-queue.md`: E3 (POD) y E6
  (incidentes) suman su propio `kind` y registran su sender, sin crear otra
  cola.
- El orden por orden, el reintento con espera creciente, el drenado de a uno y
  la persistencia en `offline-queue.json` ya están resueltos. Los archivos
  encolados (fotos, firma, evidencia) viven en el sistema de archivos; la cola
  guarda solo la referencia.
- El hueco 6 sigue abierto: un POD encolado queda con la hora de sincronización
  en el historial hasta que el back acepte la hora del evento.

**Traspaso de E3 a E6.** E3 (POD) es el primer `kind` de la cola con
archivos. E6 (evidencia de incidentes) lo repite así
(`specs/104-pod/contracts/pod-queue.md`):

- **`patch`.** `src/offline/queue-store.ts` permite actualizar el payload de
  una acción ya encolada. Cada archivo subido guarda su `fileKey` con `patch`
  antes de seguir con el siguiente; un reintento sube solo lo que falta y
  registra con las claves guardadas.
- **Carpeta por orden.** Los archivos viven en
  `Paths.document/pod/<driverId>/<orderId>/` (`src/pod/pod-files.ts`) y la cola
  guarda solo la referencia. Los borra únicamente el registro exitoso, el
  descarte del borrador y el vencimiento de uno rechazado. Cerrar un aviso y el
  logout no borran nada. E6 usa su propia carpeta, por reporte.
- **`onDropped`.** `DrainDeps` (`src/offline/drain.ts`) lo llama cuando la cola
  descarta acciones porque se rechazó un cambio anterior de la misma orden. Lo
  recibe junto con la orden real que leyó `order-status-sender`, y el sender
  del `kind` decide qué hacer con lo descartado.
- **Envío rechazado que vuelve a ser borrador.** Un `rejected` no pierde lo
  que el conductor cargó: `restoreRejectedPod` (`src/pod/draft-store.ts`) lo
  devuelve como borrador en el último paso, con un `QueueNotice`. Con la orden
  todavía en AT_DELIVERY el borrador no vence; con la orden cancelada,
  reasignada o fuera de ese estado se guarda 7 días
  (`POD_REJECTED_DRAFT_RETENTION_DAYS`). E6 decide el equivalente para un
  reporte rechazado.
- **El hueco 6 con el POD.** `POST /pod` tampoco lleva la hora del evento, así
  que un POD encolado queda en el historial con la hora en que se sincronizó,
  no con la del toque (`CreatePodDto` no tiene campo de hora). Mientras el
  envío espera, Home lo marca "Pending sync". Sigue abierto hasta que el back
  acepte la hora, como en el hueco 5.

**Traspaso de E6 a E7.** E6 (incidentes, `specs/123-incidentes/`) deja tres
piezas que la auditoría de E7 debe respetar:

- **Carriles de la cola.** `laneOf` (`src/offline/lane.ts`) da a cada incidente
  el carril `incident:<action.id>`; `order-status` y `pod` siguen en el de su
  `orderId`. Un incidente no espera detrás de los cambios de su orden y su
  rechazo no saca nada más de la cola. `applyPendingChanges` y lo que lee
  pendientes de una orden solo miran `order-status` y `pod`, así que un
  incidente encolado no marca la orden con "Pending sync".
- **Avisos `order` e `incident`.** `QueueNotice` (`src/offline/types.ts`) es
  una unión por `subject`, y `noticeKeyOf` da la clave (`order:<orderId>` o
  `incident:<draftId>`) que usan `addNotice` y `dismissNotice`. Un reporte
  rechazado vuelve a ser borrador con vencimiento
  (`INCIDENT_DRAFT_RETENTION_DAYS`, 15 días por defecto, configurable con
  `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS`) y `useIncidentDraftPurge` borra
  los vencidos con su carpeta.
- **Selectores en `src/uploads/`.** `takePhoto` y `chooseFile` (`pick-file.ts`,
  con su `pick-file.web.ts`) y `CameraRationale` (`camera-rationale.tsx`) los
  usan compliance e incidentes. Las pantallas de E6 siguen sin mockup:
  el estado de loading, empty y error de la lista y del detalle lo revisa E7
  contra `design-system.md`.

**Traspaso de E7 a la distribución.** E7 (`specs/148-endurecimiento/`) cierra
las cinco zonas y deja tres cosas para quien arme el build de producción:

- **Verificado solo en web.** Estados loading, empty y error de cada pantalla,
  targets de 60 px, texto de 16 pt y letra a 130%, axe y capturas en los dos
  viewports (360×800 y 390×844) corren en jest y en Playwright sobre Expo web,
  que es una aproximación de Android, no Android. La prueba lenta de
  `tests/pod-confirm.spec.ts` no mostró esperas reales: sola y con la suite
  completa tarda entre 5 y 8 s, y nunca reprodujo los 18 a 26 s que motivaron
  FR-024. El único tiempo real de la cola es el reintento con espera creciente
  (`QUEUE_RETRY_BASE_MS`, 5 s), que la prueba no espera porque dispara el
  drenado con el evento `online`.
- **Pasada manual que falta en el dev build** (la hace una persona con
  `pnpm android`; ningún job la corre): letra de Android al máximo en Home, una
  orden, Fatigue, Docs, Profile y Report incident, sin texto cortado ni por
  encima de 130%; TalkBack en Home y una orden, con cada control nombrado y el
  skeleton anunciado como carga; modo avión en Docs y Notifications, con el
  mensaje de sin señal y la carga sola al volver la red. Se suma lo que la
  sección de verificación en dispositivo de arriba ya pedía: GPS en background
  manejando de verdad, cola offline de punta a punta y consumo de batería.
- **Huecos del contrato que siguen abiertos**: 2 (token de push), 5 (hora del
  evento en fatiga), 6 (hora del evento en estado de orden y POD), 7 (`eta`
  nulo sin tipar) y 8 (`type` y `metadata` de notificaciones sin forma). Los
  huecos 1, 3 y 4 quedaron resueltos en las specs de E2, E5 y E6. E7 no
  resuelve ninguno: la auditoría los anota en `docs/api-audit.md`.

Fuera de las épicas, porque no hay código que un worker escriba:

- **Verificación en dispositivo** (después de E3): GPS en background
  manejando de verdad, cola offline en modo avión de punta a punta y consumo de
  batería en una jornada simulada. La hace una persona con el dev build.
- **Distribución** (después de E7): build de producción con EAS y distribución
  interna a los 5 conductores. El build demo (datos de prueba adentro) ya
  está armado; cómo se arma, se instala y qué falta para producción está en
  `docs/distribucion.md`.
- **iPhone** (decidido el 2026-12-04, pendiente de la persona): los
  conductores también usan iPhone. Falta la cuenta de Apple Developer
  (persona u organización, sin decidir) y, en la app, el identificador
  `.demo` en iOS, la ubicación en segundo plano de iOS
  (`isIosBackgroundLocationEnabled`) y un perfil iOS en `eas.json`. Para
  probar, ad hoc; para los conductores, TestFlight. La CI no prueba nada en
  iOS. Detalle en `docs/distribucion.md`.

## Carriles en paralelo

```
E1 ──┬── E2 ──┬── E3 ──┐
     │        └── E6 ──┤
     ├── E4 ───────────┼── E7
     └── E5 ───────────┘
```

Con E1 mergeada, E2, E4 y E5 podrían avanzar a la vez. El orden elegido
(2026-11-27) es E4 y E5 primero, y después E2, E3, E6 y E7. E3 y E6 esperan a
E2.

## Por qué este orden

- **E1 primero**: sin sesión ningún endpoint responde y sin tab bar no hay
  dónde montar las pantallas.
- **E2 antes que E3 y E6**: la orden activa es la pantalla más crítica y la
  que pone en pie la cola offline y el helper de uploads. POD e incidentes los
  reusan en vez de inventar los suyos.
- **E4 y E5 antes que E2** (decisión del 2026-11-27): solo dependen de la
  sesión y no necesitan cambios en el back. E2 pide decisiones de contrato
  (hueco 1) y arrastra a E3, E6 y E7, así que va después.
- **El bloqueo de "Accept" lo deja E4 como dato**: una regla de "puede
  aceptar órdenes" con sus motivos (límite diario, límite semanal, break
  vencido). La historia de E2 que construye el botón la consume.
- **E7 al final**: revisa lo que las otras dejaron, no construye pantallas.

## Decisiones técnicas transversales

- **El contrato manda.** Todo request usa el cliente generado; nada de tipos
  a mano. Si una pantalla pide algo que el contrato no tiene, la spec lo dice
  y no se inventa.
- **Una cola offline, persistida.** Cambios de estado, POD e incidentes pasan
  por la misma cola, guardada en disco y reintentada al volver la red. Los
  archivos encolados viven en el sistema de archivos de la app, no en memoria.
  Nace en E2.
- **Un helper de uploads de tres pasos.** Pedir la URL presignada, `PUT`
  directo a R2 sin Bearer, registrar en el back. Si la URL venció (900 s),
  pide otra en vez de fallar. Lo usan POD, compliance e incidentes. Nace en E2
  o en la primera épica que suba un archivo.
- **Tokens solo en `expo-secure-store`.** El estado no sensible (la cola,
  preferencias locales) puede ir en AsyncStorage.
- **Presentación**: fechas del back en UTC mostradas en `Australia/Melbourne`;
  dinero en centavos formateado a AUD solo al mostrar.
- **Permisos en contexto**: ubicación al aceptar la primera orden, cámara al
  abrir el POD o adjuntar evidencia, cada uno con su explicación previa.
- **Nativo y web**: cada pantalla con un módulo nativo (cámara, ubicación,
  firma) tiene un stub web para Playwright y el ui-reviewer, y su flujo en
  `.maestro/`. El PR avisa que una persona corre `pnpm e2e:android`.
- **El idioma de la UI es inglés** (`CLAUDE.md`). El toggle de idioma del
  perfil queda fuera hasta que haya un segundo idioma.

## Huecos del contrato (para decidir antes de la spec que los toca)

1. **`POST /tracking/location` recibe una sola posición**, sin `orderId` ni
   hora de captura (`CreateLocationDto`: lat, lng, accuracy, speed, heading,
   batteryLevel). La regla 4 pide enviar lotes. Con el contrato actual, un lote
   se manda como POSTs sucesivos y una posición atrasada queda con la hora del
   servidor. Afecta a E2. Resuelto en la spec de E2 (2026-11-29): la app
   manda solo la posición más reciente de cada lote y descarta las
   anteriores. El recorrido completo con horas reales espera a que el back
   acepte lotes con hora de captura.
2. **No hay endpoint para registrar el push token.** Sin él el back no puede
   mandar push. E5 hace solo las notificaciones in-app hasta que exista. La épica que
   traiga push también agrega la fila "Push notifications" en Preferences del
   perfil: E5 omite esa sección entera (decisión del 2026-11-28).
3. **`PATCH /users/{id}` no tiene preferencias** (`UpdateUserDto`: fullName,
   phone, abn, licenceClass, licenceNumber, emergencyContact). Los toggles de
   push y ubicación en background del perfil serían ajustes locales del
   teléfono. Resuelto en la spec de E5 (2026-11-28): Preferences no se
   muestra en E5; la fila de ubicación la agrega E2 y la de push, la épica
   que traiga push.
4. **Incidentes**: offline sí o no, dónde vive "Report incident" en la
   navegación y cuántos adjuntos por reporte. Son las preguntas abiertas del
   requerimiento; se cierran en la spec de E6. Resuelto en la spec de E6
   (2026-12-01): un reporte sin red entra en la cola offline de E2 y, si el
   back lo rechaza, vuelve a ser borrador; "Report incident" es un botón en
   Home y en la orden en curso, y "My incidents" una fila del perfil (la tab
   bar no cambia); hasta 5 archivos de evidencia por reporte (revisión de la
   spec, 2026-12-01). Un reporte rechazado vuelve a borrador y vence a los 15
   días, plazo configurable con `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS`.
5. **Los eventos de fatiga no llevan hora** (`POST /fatigue/start-day`,
   `/start-break`, `/end-break`, `/end-day` no tienen body): el servidor usa la
   hora en que recibe el pedido. Por eso E4 no encola estas acciones sin red.
   Encolarlas exige que el back acepte la hora del evento.
6. **`POST /orders/{id}/status` no lleva hora** (`UpdateOrderStatusDto`:
   status y location): el servidor registra el paso cuando recibe el pedido.
   E2 sí encola los cambios de estado, así que uno hecho sin red queda en el
   historial de la orden con la hora en que se sincronizó, no con la del toque.
   La app muestra la hora del toque solo mientras el cambio está pendiente
   (spec de E2, 2026-11-29). El back debería aceptar la hora del evento, como
   en el hueco 5. Afecta a E2 y a E3 (el POD encolado).
7. **`GET /tracking/order/{id}/eta` no tipa la respuesta nula.** El contrato dice
   "null if untrackable" pero `EtaResponseDto` no admite `null`; la app lee la
   respuesta como `Eta | null` por fuera del tipo generado. Lo halló la
   auditoría de E7 (`docs/api-audit.md`). Hace falta que el contrato declare
   el caso nulo.
8. **`NotificationResponseDto.type` es texto libre y `metadata` no tiene
   forma.** La app no puede mostrar una etiqueta neutra por tipo ni abrir la
   pantalla de destino de una notificación. Lo halló la auditoría de E7. Hace
   falta que el back documente los tipos y la forma de `metadata`.
