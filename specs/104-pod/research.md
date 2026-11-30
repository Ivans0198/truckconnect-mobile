# Research: POD (prueba de entrega)

Decisiones técnicas del plan de [spec.md](./spec.md). Cada una dice qué se
eligió, por qué y qué se descartó. Lo que E2 y E5 ya decidieron se reusa y no
se repite aquí: la cola offline de `src/offline/` (su contrato está en
`specs/84-ordenes-run-activo/contracts/offline-queue.md`), el helper
`uploadWithPresignedUrl` de `src/uploads/`, el cliente tipado con su
middleware de sesión, `formatAud` y el formateador de Melbourne, `expo-network`
conectado a `onlineManager`, y los mocks del dev build como handlers planos.

## R1. La cámara del paso 1: `expo-camera`

- **Decision**: el paso 1 usa `CameraView` de `expo-camera` (nueva dependencia,
  con `pnpm exec expo install expo-camera`), con la cámara trasera, el flash
  como estado de la pantalla (prop `flash`, `"off"` u `"on"`) y
  `takePictureAsync({ quality: POD_PHOTO_QUALITY })`. El encuadre de esquinas,
  las indicaciones y el disparador se dibujan encima, como en el mockup 15.
  El permiso se pide con `useCameraPermissions` del mismo paquete.
- **Rationale**: el mockup es una cámara propia a pantalla completa con un
  encuadre y controles grandes encima. `expo-image-picker` (ya instalado para
  compliance) abre la cámara del sistema: no admite encuadre ni controles
  propios, y su pantalla cambia según el fabricante del teléfono. Los mockups
  mandan (`CLAUDE.md`).
- **Alternatives considered**: `launchCameraAsync` de `expo-image-picker`, sin
  dependencia nueva. Se descartó por lo anterior. `react-native-vision-camera`:
  más potente, pero no hace falta nada de lo que agrega y no es parte del SDK.
- **Justificación de una línea para el PR**: `expo-camera`: la cámara propia a
  pantalla completa del mockup 15, que la cámara del sistema no permite.

## R2. La firma: `react-native-svg` y `PanResponder`, sin dependencia nueva

- **Decision**: `SignaturePad` dibuja los trazos con `react-native-svg` (ya
  instalado) y los captura con `PanResponder` de React Native. Cada trazo es
  una lista de puntos; el pad guarda los trazos en su estado y avisa si está
  vacío. Al avanzar, `exportSignature` convierte el dibujo en PNG:
  - nativo: `Svg.toDataURL` (base64 PNG) y se escribe a un archivo con
    `expo-file-system`;
  - web (`export-signature.web.ts`): los mismos trazos se pintan en un
    `<canvas>` fuera de pantalla y se toma `toDataURL("image/png")`.

  "Clear" vacía la lista de trazos.

- **Rationale**: `react-native-signature-canvas` (lo que nombra
  `PROMPT_MOBILE.md`) corre dentro de un WebView: suma dos dependencias
  (`react-native-signature-canvas` y `react-native-webview`), no funciona en
  Expo web y el trazo se siente con retraso en teléfonos de gama baja. Con
  `react-native-svg` el pad es el mismo componente en Android y en web, así que
  Playwright y el ui-reviewer ven la pantalla real.
- **Alternatives considered**: `react-native-signature-canvas` (lo anterior);
  `@shopify/react-native-skia` (pesada para un solo recuadro);
  `react-native-view-shot` para la captura (dependencia nueva cuando
  `toDataURL` ya lo hace). Si en el dispositivo `toDataURL` fallara, la
  alternativa es `react-native-view-shot`, con su línea de justificación.

## R3. La foto entra en el contrato

- **Decision**: `POD_PHOTO_QUALITY = 0.6` en JPEG. Después de capturar, la app
  lee el tamaño del archivo; si pasa de `POD_MAX_FILE_BYTES` (10 485 760, el
  máximo de `RequestPodUploadUrlDto`), la vista previa dice "This photo is too
  large. Retake it." y no ofrece "Use photo". La firma es PNG y pesa unos KB.
- **Rationale**: una foto de 12 MP con calidad 0.6 queda entre 1 y 4 MB, muy
  por debajo del límite, y alcanza para ver pallets. El caso de un archivo
  mayor existe en teoría y no puede terminar en un rechazo del back con el
  receptor ya ido.
- **Alternatives considered**: `expo-image-manipulator` para achicar siempre.
  Dependencia nueva para un caso que la calidad fija ya evita.

## R4. Dónde viven el borrador y los archivos

- **Decision**:
  - Los archivos del POD van a `Paths.document/pod/<driverId>/<orderId>/`
    (`photo.jpg`, `signature.png`). La foto de la cámara llega a la caché y se
    mueve ahí al tocar "Use photo"; la firma se escribe ahí al avanzar del
    paso 2.
  - El borrador (FR-009) es un store de Zustand con `persist`, guardado en
    `pod-drafts.json` del directorio de documentos con el mismo
    `StateStorage` de archivo que la cola (se generaliza `queue-storage.ts` en
    `file-storage.ts`, con el nombre de archivo como parámetro). Un borrador
    por `driverId` + `orderId`: paso actual, rutas y horas de la foto y la
    firma, nombre, rol y notas.
  - Web: `file-storage.web.ts` usa `localStorage` (como hoy la cola) y
    `pod-files.web.ts` guarda los archivos como data URIs en memoria.
- **Rationale**: el directorio de documentos sobrevive a cierres y reinicios;
  la caché no (el sistema la puede vaciar). La carpeta por orden hace que
  borrar un POD sea borrar una carpeta, sin listas de archivos sueltos.
- **Alternatives considered**: guardar los archivos en base64 dentro del JSON
  del borrador o de la cola. Infla un archivo que se reescribe en cada
  cambio. AsyncStorage: no está instalado y tiene límites de tamaño en Android.

## R5. Las rutas del flujo

- **Decision**: `app/orders/[id]/pod.tsx` pasa a ser una carpeta:
  - `app/orders/[id]/pod/_layout.tsx`: Stack sin encabezado; el
    `PodHeader` con la X y el indicador de pasos va dentro de cada pantalla.
  - `pod/index.tsx`: decide a dónde ir. Sin borrador, al paso 1; con borrador,
    al paso guardado (`router.replace`). Si la orden no está en AT_DELIVERY
    (FR-003), muestra el estado y "Back to the order".
  - `pod/photo.tsx`, `pod/signature.tsx`, `pod/confirm.tsx`: componen
    `PodPhotoScreen`, `PodSignatureScreen` y `PodConfirmScreen` de
    `src/pod/`.

  El root `_layout.tsx` cambia `orders/[id]/pod` por la carpeta. "Complete
  delivery" de E2 sigue empujando `/orders/{id}/pod`.

- **Rationale**: cada paso es una pantalla con su URL: "Retake", "Edit
  signature" y la reanudación son navegaciones, y cada historia prueba su
  pantalla sola con un borrador sembrado.
- **Alternatives considered**: una sola pantalla con el paso en estado local.
  Mezcla la cámara con el formulario y el botón atrás de Android no vuelve un
  paso.

## R6. Un solo envío, con red o desde la cola

- **Decision**: `sendPod(pod, deps)` en `src/pod/send-pod.ts` hace los tres
  pasos del contrato y devuelve un resultado discriminado:
  1. Por cada archivo sin clave: `uploadWithPresignedUrl` con
     `POST /orders/{id}/pod/upload-url` (`asset`, `mimeType`, el tamaño que da
     el helper). Cada clave obtenida se informa con `onKey` antes de seguir.
  2. `POST /orders/{id}/pod` con `photoKey`, `signatureKey`, `signedByName`,
     `signedByRole`, `notes` y `location` (los opcionales solo si existen).
  3. El resultado: `done` (con la orden de la respuesta), `retry` (sin red,
     5xx, 429, 401, o un `UploadError` de tipo `offline`, `server` o
     `rate-limited`) o `rejected` (otro 4xx, o un `UploadError` `rejected`).

  "Submit & Mark Delivered" (US3) llama a `sendPod` directo si hay red y la
  orden no tiene cambios en la cola. Con `retry`, o sin red, o con un cambio
  de la orden todavía en la cola, encola (US4) con las claves que ya se
  obtuvieron. El sender de la cola (`pod-sender.ts`) llama al mismo `sendPod`.

- **Rationale**: con red el conductor ve el resultado y un rechazo explicado
  (escenario 8 de US3) en la misma pantalla. Sin red no espera nada. Un solo
  `sendPod` evita dos caminos que hagan lo mismo de forma distinta. Si un
  cambio de la orden está en la cola, el POD no puede adelantarse (regla 1 de
  la cola): por eso va directo a la cola.
- **Alternatives considered**: encolar siempre y mirar la cola desde la
  pantalla. El rechazo llegaría como aviso de la cola, no como mensaje en el
  paso 3, y el conductor no sabría si esperar.

## R7. Lo que la cola suma para el POD

- **Decision**:
  - `QueuedPayload` suma `{ kind: "pod"; orderId; files; receiver; notes;
location; keys }` ([data-model.md](./data-model.md)).
  - `useQueueStore` suma `patch(id, changes)` para guardar `keys.photo` y
    `keys.signature` apenas se suben (FR-028): un reintento no vuelve a subir.
  - `DrainDeps` suma `onDropped`: los elementos que salen de la cola detrás
    de un rechazo se avisan con la orden real, para que un POD arrastrado
    vuelva a ser borrador (R8). `QueueNotice` no cambia.
  - Al salir un POD como `done`, el drenado llama a `discardPodFiles`.
  - `enqueuePod` no agrega un segundo POD de la misma orden (FR-029).
  - `use-queue-drain.ts` registra `pod: createPodSender(queryClient)`.
  - El drenado, el orden, la espera creciente y la persistencia no cambian.
- **Rationale**: es lo que el contrato de la cola de E2 pide para un `kind`
  nuevo ("Lo que E3 y E6 agregan"), más el `patch` que exige no subir dos
  veces la misma foto.
- **Alternatives considered**: guardar las claves fuera de la cola, en otro
  store. Dos fuentes de verdad para el mismo envío.

## R8. Un POD rechazado vuelve a ser borrador

- **Decision**: ante `rejected`, `pod-sender` pide la orden
  (`fetchOrder`). Si está DELIVERED y tiene `pod`, el envío cuenta como
  `done`: el registro anterior llegó al back y se perdió la respuesta. Si no,
  el POD sale de la cola y `restoreRejectedPod` lo convierte en el borrador
  de la orden en el paso 3 (decisión de la revisión de la spec, FR-028):
  - con la orden en AT_DELIVERY, el borrador no vence y el aviso invita a
    enviarlo de nuevo;
  - con la orden en otro estado, cancelada, o con 403/404 (reasignada o
    inexistente), el borrador vence a los `POD_REJECTED_DRAFT_RETENTION_DAYS`
    (7) y el aviso dice qué pasó y que la evidencia se guarda 7 días.

  Las claves de subida no se conservan: un reintento sube de nuevo. Los
  borradores vencidos se borran al hidratar el store y al volver la app al
  frente (`purgeExpiredDrafts`); no hay temporizador en segundo plano.
  Un POD arrastrado por el rechazo de un cambio anterior llega por
  `onDropped` y recibe el mismo trato.

- **Rationale**: la foto y la firma son la prueba de que se entregó, y el
  receptor ya no está para firmar otra vez. Con la orden en AT_DELIVERY, el
  rechazo suele ser un dato que el conductor puede corregir (un nombre, una
  nota). Con la orden cancelada o reasignada, la evidencia sirve para un
  reclamo durante unos días, pero guardarla para siempre llena el teléfono.
  El criterio de "ya entró" es el mismo "paso repetido" de
  `order-status-sender` en E2.
- **Alternatives considered**: borrar al cerrar el aviso (la versión anterior
  de la spec): una sola lectura apurada del aviso perdía la evidencia.
  Conservar las claves de subida: el back no garantiza que sigan valiendo
  después de un rechazo, y un registro con una clave vencida sería un segundo
  rechazo.

## R9. La orden entregada sin red deja de estar en curso

- **Decision**: `applyPendingChanges` mira también los POD de la cola: con uno
  de la orden, `status` pasa a DELIVERED y `pendingDelivery` lleva la hora del
  toque. `useTrackingSync` pasa a leer las órdenes en curso con los cambios
  pendientes aplicados: un POD encolado detiene el seguimiento (US4,
  escenario 3). Home y la orden activa ya usan `applyPendingChanges`.
- **Rationale**: hoy `useTrackingSync` lee solo las órdenes del servidor, así
  que con un POD encolado el GPS seguiría corriendo hasta que vuelva la red:
  gasta batería y manda posiciones de una orden ya entregada.

## R10. La ubicación del POD y "Location verified"

- **Decision**: `podLocation()` usa `lastKnownLocation()` de
  `src/tracking/tracking.ts` (la última posición del seguimiento). Si no hay
  una y el permiso de ubicación en primer plano está dado, pide
  `Location.getLastKnownPositionAsync`; nunca pide un permiso nuevo. La
  distancia a `deliveryLat`/`deliveryLng` es una función pura
  (`distanceMeters`, haversine) y `locationCheckOf` devuelve
  `{ kind: "near"; meters } | { kind: "far"; km } | { kind: "unknown" }` con
  `POD_NEAR_RADIUS_M = 200`. La misma posición viaja como `location` en el
  POD.
- **Rationale**: el seguimiento de E2 ya tiene una posición reciente de la
  orden activa; pedir otra demora el paso 2 en un sótano. La aclaración 3 dice
  que la fila solo informa.

## R11. Las horas del paso 3

- **Decision**: "Arrived" sale del evento de la orden con `toStatus`
  AT_DELIVERY (`createdAt`); si ese paso está en la cola, de su
  `pendingSteps` (hora del toque). Sin ninguno de los dos, la fila no se
  muestra. "Unloaded" es la hora de captura de la foto y los minutos desde la
  llegada (`formatMinutesBetween`, en `src/format/time.ts`). La hora de la
  firma es la del momento en que se avanzó del paso 2.
- **Rationale**: el contrato no tiene una hora de llegada propia; el historial
  de eventos sí. Las horas del teléfono no viajan al back (hueco 6).

## R12. El cierre del flujo

- **Decision**: con `done`, la app guarda la orden de la respuesta en
  `["orders", id]`, invalida `["orders"]`, borra el borrador y los archivos, y
  muestra `PodSuccess` en la misma ruta: "Delivery complete", el número de
  orden y "Back to Home" (que hace `router.dismissTo("/")`). Con la cola, el
  mismo final dice "Saved. It will sync when you're back online".
- **Rationale**: el mockup pide una celebración y volver a Home; una pantalla
  de confirmación con un botón grande es comprobable y no depende de
  temporizadores (spec, Assumptions).

## R13. Descartar con la X

- **Decision**: la X abre `DiscardDialog`, un `Modal` propio con "Discard this
  delivery?", "Discard" (peligro) y "Keep editing". `Alert.alert` no se usa.
- **Rationale**: `Alert.alert` no hace nada en React Native Web, así que
  Playwright y el ui-reviewer no verían el diálogo, y en jest hay que
  mockearlo. Un `Modal` se prueba por rol y texto.

## R14. Permisos y textos nativos

- **Decision**: `app.json` suma el config plugin de `expo-camera` con
  `cameraPermission`: "TruckConnect uses the camera to photograph deliveries
  and your compliance documents." El mismo texto reemplaza el del plugin de
  `expo-image-picker`, porque en iOS el permiso de cámara es uno solo.
  `recordAudioAndroid: false` y sin micrófono. La explicación previa reusa el
  patrón de `CameraRationale` de compliance con su propio texto.
- **Rationale**: la cámara se pide en contexto (perfil del stack) y el texto
  del sistema no puede hablar solo de documentos.

## R15. Web y jest

- **Decision**:
  - `pod-camera.web.tsx` reemplaza la cámara: un recuadro con el encuadre y
    un disparador que devuelve una imagen fija del bundle
    (`assets/test/pod-photo.jpg`). Así se ve el paso 1 y se recorre el flujo.
  - `SignaturePad` es el mismo en web; solo cambia `export-signature.web.ts`.
  - En jest, `expo-camera` se reemplaza por un doble en
    `src/test/native-doubles.ts` (como `expo-location` en E2) y los archivos
    con el doble de `expo-file-system` que ya usa la cola.
- **Rationale**: el perfil pide un sustituto web por módulo nativo, y que jest
  solo reemplace módulos nativos en el borde.

## R16. Dev build y Maestro

- **Decision**: `src/mocks/dev-orders-handlers.ts` responde
  `POST /orders/{id}/pod/upload-url` (una URL del mismo mock), el `PUT` a esa
  URL y `POST /orders/{id}/pod` (la orden pasa a DELIVERED con su `pod`).
  Flujos nuevos:
  - `.maestro/pod.yaml`: con la orden de prueba en AT_DELIVERY, permiso de
    cámara, foto con la cámara virtual del emulador, firma con un `swipe`,
    nombre, confirmar y ver "Delivery complete".
  - `.maestro/pod-offline.yaml`: lo mismo en modo avión; Home muestra
    "Pending sync"; al salir del modo avión la marca desaparece.

  Ninguno se da por pasado sin correrlo: el PR de cada historia pide a una
  persona `pnpm e2e:android`.

- **Rationale**: la cámara, el permiso y la cola con archivos solo se prueban
  de verdad en el emulador (`CLAUDE.md`).

## R17. Las horas del POD encolado (hueco 6)

- **Decision**: el POD no manda hora de foto ni de firma (`CreatePodDto` no
  las tiene). Mientras está en la cola, la app muestra las del teléfono;
  cuando el back lo registra, las que muestra la orden son las del back
  (`photoUploadedAt`, `signedAt`).
- **Rationale**: el contrato manda. El hueco 6 del plan maestro ya lo registra
  y suma E3 como afectada.
