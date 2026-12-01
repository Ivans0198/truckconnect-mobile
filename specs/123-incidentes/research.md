# Research: Incidentes

Decisiones técnicas del plan de [spec.md](./spec.md). Cada una dice qué se
eligió, por qué y qué se descartó. Lo que ya decidieron las épicas anteriores
se reusa y no se repite aquí: la cola offline de `src/offline/` (contrato en
`specs/84-ordenes-run-activo/contracts/offline-queue.md`, con lo que sumó E3 en
`specs/104-pod/contracts/pod-queue.md`), `uploadWithPresignedUrl` de
`src/uploads/`, el cliente tipado con su middleware de sesión, el formateador
de Melbourne, `ConfirmDialog` de `src/ui/`, `expo-network` conectado a
`onlineManager` y los mocks del dev build como handlers planos.

No hay ninguna dependencia nueva: `expo-image-picker`, `expo-document-picker`,
`expo-file-system` y `expo-linking` ya están instalados.

## R1. Un carril por elemento de la cola, no solo por orden

- **Decision**: la cola deja de usar `action.orderId` directamente para ordenar
  y para descartar. Una función pura `laneOf(action)` en `src/offline/lane.ts`
  devuelve el carril: `orderId` para `order-status` y `pod`, y
  `incident:<action.id>` para `incident`. `nextSendable`, la espera tras un
  `retry` (`waitingOrders` pasa a `waitingLanes`) y `dropRejected` usan el
  carril. Para `order-status` y `pod` el comportamiento no cambia.
- **Rationale**: un incidente puede no tener orden (`orderId: null`) y, aunque
  la tenga, no depende de su estado: el back solo valida que la orden sea del
  conductor. Si compartiera el carril de la orden, un incidente rechazado
  arrastraría fuera de la cola un cambio de estado o un POD de esa orden, y
  un cambio de estado reintentándose frenaría el reporte de una avería. Con un
  carril propio, cada reporte sale cuando puede y su rechazo solo lo afecta a
  él.
- **Alternatives considered**: usar el `orderId` del incidente cuando existe.
  Se descartó por el arrastre descrito, que perdería un cambio de estado en
  silencio (un `Blocker` según el perfil). Un carril común a todos los
  incidentes: un reporte reintentándose frenaría a los demás sin motivo.

## R2. El aviso de la cola deja de ser solo de órdenes

- **Decision**: `QueueNotice` pasa a ser una unión discriminada:
  `{ subject: "order"; orderId; orderNumber; message }` o
  `{ subject: "incident"; draftId; message }`, con una clave derivada
  (`noticeKeyOf`) para `addNotice` y `dismissNotice`. La orden en curso sigue
  mostrando solo los avisos `order` de su orden. Los avisos `incident` se ven
  en Home, sobre el botón "Report incident", y arriba de "My incidents", con
  "Open report" (abre el borrador) y cerrar (no borra nada).
- **Rationale**: el drenado ya sabe agregar un aviso por cada rechazo; reusar
  ese canal evita un segundo sistema de avisos. Home es donde el conductor
  vuelve siempre, y la lista es donde busca su reporte.
- **Alternatives considered**: sin aviso, solo la fila "Not sent" en la lista.
  La spec pide un aviso (historia 5, escenario 1). Un aviso del sistema
  operativo: no hay push (hueco 2 del plan maestro).

## R3. Un solo `sendIncident`, con red o desde la cola

- **Decision**: `src/incidents/send-incident.ts` sube la evidencia que falta y
  registra el reporte. Lo usan el formulario (con red) y el sender de la cola.
  Recorre los archivos en orden; por cada uno pide la URL con
  `POST /incidents/upload-url`, sube con `uploadWithPresignedUrl` y llama
  `onKey(index, fileKey)` antes de seguir. Después hace `POST /incidents`.
  Devuelve `done` con el incidente, `retry` con las claves que ya tiene, o
  `rejected` con el estado y el mensaje del back (`ApiErrorDto.message`, que
  puede ser una lista). La clasificación usa `classifyResult` de la cola.
- **Rationale**: es el mismo patrón que `sendPod` (E3). Un solo envío
  garantiza que con red y sin red se mande exactamente lo mismo, y `onKey`
  permite que un reintento no suba dos veces el mismo archivo (FR-013,
  FR-026).
- **Alternatives considered**: subir al adjuntar. El requerimiento lo
  desaconseja por los archivos huérfanos.

## R4. Con red se intenta directo; cualquier fallo temporal encola

- **Decision**: `useSubmitIncident` copia la evidencia a la carpeta del reporte
  (R5) y, si `onlineManager.isOnline()`, llama `sendIncident`. Con `done`
  borra la carpeta, invalida `["incidents"]` y navega al detalle. Con `retry`
  (sin red, 5xx, 429, 401 sin renovar) o sin red desde el principio, encola el
  reporte con las claves ya obtenidas y muestra "Saved. It will send when
  you're back online". Con `rejected` muestra el mensaje en el formulario,
  conserva todo y borra la carpeta copiada (el formulario sigue teniendo los
  originales).
- **Rationale**: FR-015 y FR-025. El 429 nunca descarta lo cargado: encolar lo
  convierte en "reintentar en un momento" con la espera creciente de la cola.
- **Alternatives considered**: con 429 solo avisar y dejar el formulario
  abierto. Con la cola disponible es peor: obliga al conductor a volver a
  tocar.

## R5. Los archivos: una carpeta por reporte

- **Decision**: al tocar "Submit report", cada archivo adjunto se copia a
  `Paths.document/incidents/<driverId>/<reportId>/<n>.<ext>`
  (`src/incidents/incident-files.ts`, con `.web.ts` en memoria). `reportId` lo
  genera el teléfono y es el `id` de la acción encolada. La cola guarda solo
  las rutas. Borran la carpeta: el registro exitoso, el descarte de un
  borrador rechazado, el vencimiento de un borrador rechazado (R15) y un
  rechazo directo con red (R4). El logout y cerrar un aviso no borran nada.
- **Rationale**: es el patrón de carpeta de E3. Copiar al enviar, y no al
  adjuntar, evita escribir en disco archivos que el conductor quita o
  descarta, y saca los archivos de la caché, que el sistema puede vaciar
  mientras el reporte espera en la cola.
- **Alternatives considered**: copiar al adjuntar. Obliga a limpiar en cada X
  y en cada descarte, y no aporta nada: el formulario sin enviar no se
  persiste (spec, aclaración 1).

## R6. Un rechazo desde la cola vuelve a ser borrador

- **Decision**: `src/incidents/draft-store.ts` es un store de Zustand
  persistido en `incident-drafts.json` (con `createFileStorage`), con los
  borradores rechazados del conductor: los campos, las rutas de los archivos
  en la carpeta del reporte, el mensaje del rechazo y la hora. El sender, ante
  `rejected`, devuelve el aviso `incident`; `onDropped` de `useQueueDrain`
  llama `restoreRejectedIncident(action, message)`, que crea el borrador con
  las claves vacías y su `expiresAt` (R15). "My incidents" los lista arriba
  con "Not sent" y "Deleted in N days"; tocar uno abre el formulario con
  `?draft=<id>`. Enviar de nuevo usa el mismo flujo; con `done` o al encolar,
  el borrador se borra. "Discard this report?" lo borra con su carpeta. Al
  vencer se borra solo (FR-028, FR-028a).
- **Rationale**: un reporte rechazado sigue siendo lo que el conductor quiso
  contar, y la evidencia puede ser lo único que tiene. Las claves se vacían
  porque un rechazo puede deberse a una clave vieja; volver a subir cuesta un
  huérfano, no un reporte perdido.
- **Alternatives considered**: no vencer nunca. Era la primera versión del
  plan; la revisión de la spec pidió un plazo para no acumular evidencia
  (hasta 50 MB por reporte) en el teléfono de un borrador olvidado.

## R7. Elegir evidencia: los selectores de compliance, movidos a `src/uploads/`

- **Decision**: `takePhoto` y `chooseFile` salen de
  `src/compliance/pick-file.ts` a `src/uploads/pick-file.ts`, y `chooseFile`
  recibe la lista de tipos aceptados. `PickedFile` suma `sizeBytes` (de
  `asset.fileSize` o `asset.size`, y si falta, `File(uri).size`).
  `CameraRationale` pasa a `src/uploads/` con el texto como prop. Compliance
  importa desde ahí sin cambiar de comportamiento. En web, `pick-file.web.ts`
  hace que `takePhoto` devuelva la foto fija `assets/test/pod-photo.jpg`, como
  la cámara web de E3, para que Playwright vea miniaturas.
- **Rationale**: es la segunda feature que elige archivos con la misma lógica;
  que incidentes importe de `src/compliance/` acoplaría dos features. La
  cámara del sistema alcanza aquí: no hay mockup con encuadre propio, y el
  requerimiento pide "un toque desde el formulario", que `launchCameraAsync`
  cumple.
- **Alternatives considered**: `CameraView` propia como el POD. Más código y
  una pantalla extra sin pedido del producto.

## R8. Validación del formulario como función pura

- **Decision**: `validateIncidentForm(form)` en `src/incidents/validation.ts`
  recorta los textos y devuelve los errores por campo o el cuerpo listo para
  el contrato (`CreateIncidentDto` sin `evidence`). Nunca incluye
  `reasonOther` si el motivo no es `OTHER`, nunca incluye `driverId`, y omite
  `orderId` con "No order". `setReason` en el estado del formulario borra
  `reasonOther` al salir de `OTHER` (FR-006). `validateEvidenceFile(file,
count)` rechaza tipo, tamaño y el sexto archivo (tope de 5, revisión de la
  spec).
- **Rationale**: lo que más rechazos produce (el `reasonOther` sobrante) queda
  probado sin pantalla (SC-004). Los límites salen del contrato
  (`CreateIncidentDto`, `RequestIncidentUploadUrlDto`).

## R9. Órdenes del selector

- **Decision**: "Order" lista las órdenes de hoy del conductor
  (`ORDERS_TODAY_KEY`, la consulta de Home), con los pendientes de la cola
  aplicados, más "No order". La orden por defecto es la que llega por
  `?orderId=` (desde la orden en curso) o, si no, la orden en curso
  (`ORDERS_IN_PROGRESS_KEY`). Si la lista falla o no carga, el selector
  muestra solo "No order" y la orden por defecto si se conoce; el formulario
  no se bloquea.
- **Rationale**: FR-007 y la suposición de la spec. El back ya devuelve solo
  las órdenes del conductor. No se pide nada nuevo al back.

## R10. Lista: `useInfiniteQuery` con página y límite siempre presentes

- **Decision**: `useMyIncidents` usa `useInfiniteQuery` con la clave
  `["incidents", "list"]`, `GET /incidents` con `page` y
  `limit: INCIDENTS_PAGE_LIMIT` (20) siempre, y `getNextPageParam` desde
  `page < totalPages`. La lista es una `FlatList` con `onEndReached` y
  `RefreshControl`. Arriba van, en este orden, los borradores rechazados
  ("Not sent") y los reportes encolados ("Pending sync") del conductor,
  leídos de sus stores; no se mezclan con los datos del servidor en Query.
  El back ya ordena del más nuevo al más viejo; la app no reordena.
- **Rationale**: FR-017 y FR-018. `page` y `limit` son obligatorios (un pedido
  sin ellos es un 400). Los pendientes no son datos del servidor: el perfil
  prohíbe copiarlos a Query.
- **Alternatives considered**: paginación con botones. Peor con una mano.

## R11. Detalle, evidencia y enlaces que vencen

- **Decision**: `useIncident(id)` con `["incidents", id]`. Las fotos se
  muestran con `Image` de React Native desde `downloadUrl`; si una falla al
  cargar (enlace vencido), el detalle hace `refetch` una vez y vuelve a
  intentar. Tocar una foto abre una vista a pantalla completa (un `Modal`).
  Un PDF se abre con `Linking.openURL(downloadUrl)` (`expo-linking`), que
  delega en el visor del teléfono. 404 y 403 se muestran como "This report
  isn't available" con "Back to my incidents".
- **Rationale**: FR-022 y FR-024. El contrato no dice cuánto dura
  `downloadUrl`; volver a pedir el reporte es la única forma de obtener otro.

## R12. Rótulos y textos derivados como funciones puras

- **Decision**: `src/incidents/labels.ts` tiene `INCIDENT_REASON_LABELS`
  (los once en inglés, en el orden del contrato), `INCIDENT_STATUS_LABELS`
  ("Open", "In review", "Solved") y `reasonTextOf(incident)` (el
  `reasonOther` si es `OTHER` y existe, si no el rótulo). `isRedacted`
  depende solo de `redactedAt`. La fila muestra "Details cleared" si el
  título es `null`. Las fechas pasan por el formateador de Melbourne
  existente.
- **Rationale**: FR-005, FR-020 y FR-023. Un `title: null` no rompe nada
  porque ningún componente lo lee sin pasar por estas funciones.

## R13. Navegación

- **Decision**: tres rutas en la raíz, al lado de `documents/new`:
  `app/incidents/new.tsx` (formulario, con `orderId` y `draft` opcionales),
  `app/incidents/index.tsx` (lista) y `app/incidents/[id].tsx` (detalle). Home
  suma un botón "Report incident" debajo de `ComplianceBanner`; la orden en
  curso suma "Report incident" con `?orderId=`; el perfil suma la fila "My
  incidents". La tab bar no cambia (aclaración 2). Al registrar, el formulario
  reemplaza su ruta por la del detalle (`router.replace`), así "atrás" no
  vuelve a un formulario enviado.
- **Rationale**: es como E5 abrió el formulario de documentos y como E2 abrió
  el detalle de orden. Detalle en [contracts/routes.md](./contracts/routes.md).

## R14. Mocks del dev build y pruebas

- **Decision**: `src/mocks/dev-incidents-handlers.ts` responde los cuatro
  endpoints con un estado en memoria (una lista con un reporte redactado de
  ejemplo y lo que se registre) y el `PUT` a una URL de subida falsa, como los
  handlers de órdenes. `src/test/server.ts` suma handlers felices de
  incidentes. Las pantallas se prueban con msw en los paths del contrato; solo
  se reemplazan los selectores de archivos y el disco en el borde. Playwright
  (`tests/incident-report.spec.ts`, `tests/my-incidents.spec.ts` y
  `tests/incident-detail.spec.ts`, uno por pantalla) responde con `page.route` y cubre: formulario
  vacío, con errores, con "Other", con evidencia y tope de 5; lista con
  reportes, vacía, con "Pending sync" y "Not sent" (con "Deleted in N days" y
  la hora fija), y error; detalle normal,
  redactado, con PDF y no encontrado. Maestro: `.maestro/incident-report.yaml`
  (Home, cámara, envío) y `.maestro/incident-offline.yaml` (modo avión,
  "Pending sync" y envío al volver la red).
- **Rationale**: el perfil exige Maestro para cámara, permisos y cola, y una
  captura por estado nuevo en cada viewport.

## R15. El plazo de un borrador rechazado: configuración de la app

- **Decision**: el plazo sale de `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS`.
  `src/incidents/config.ts` exporta
  `resolveDraftRetentionDays(value: string | undefined): number`, pura: un
  entero positivo se usa tal cual; vacío, cero, negativo, decimal o texto
  devuelve `INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT` (15) y registra un
  `console.warn` con el valor recibido. El mismo archivo exporta
  `INCIDENT_DRAFT_RETENTION_DAYS = resolveDraftRetentionDays(process.env.EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS)`,
  con el acceso literal que Expo necesita para incrustar la variable al
  construir. `restoreRejectedIncident` guarda
  `expiresAt = rejectedAt + días * 86 400 000 ms`. `purgeExpiredIncidentDrafts(now, { keep })`
  borra los vencidos con su carpeta, menos el `keep` (el borrador abierto en
  el formulario). `useIncidentDraftPurge` lo corre al montar y cuando
  `AppState` pasa a `active`, montado en `app/(tabs)/_layout.tsx` al lado de
  `usePurgeExpiredDrafts` del POD. `daysUntilDeletion(expiresAt, now)` da los
  días que faltan redondeados hacia arriba, y `deletionTextOf` el texto
  ("Deleted in 12 days", "Deleted in 1 day", "Deleted today").
- **Rationale**: es el mismo patrón que `resolveApiBaseUrl` con
  `EXPO_PUBLIC_API_URL`: el proyecto ya configura la app por variables
  `EXPO_PUBLIC_*`, que se fijan por perfil en `eas.json` o en el entorno, y
  se prueban como una función pura sin montar nada. Guardar `expiresAt` al
  rechazar hace que un cambio de plazo en una versión nueva no adelante ni
  atrase los borradores ya guardados. Un valor inválido nunca borra antes de
  tiempo: cae al defecto. La limpieza al abrir y al volver al frente es la
  misma regla que el POD de E3.
- **Alternatives considered**: `app.json` → `extra` leído con
  `expo-constants`. Funciona igual, pero el proyecto no usa `extra` para nada
  y sí usa `EXPO_PUBLIC_*`; dos mecanismos para lo mismo confunden. Un
  ajuste del back: no existe en el contrato. Un temporizador en segundo
  plano: Android no garantiza que corra, y la limpieza al abrir alcanza para
  liberar espacio.
