# Auditoría del consumo del contrato

Qué endpoints de `docs/openapi.json` usa la app, qué lee de cada uno y cómo
reacciona a cada error documentado. La lista de endpoints vive en
`src/api/used-endpoints.ts` (`USED_ENDPOINTS`); `src/api/contract-errors.test.ts`
falla si un endpoint de la lista no existe en el contrato, si el código llama a
uno que no está en la lista o si un error documentado no tiene `kind` ni
mensaje. Fuente: specs/148-endurecimiento (FR-017, FR-019 a FR-021).

## Cómo se ve cada error

El `kind` sale del status (`failureFromResponse`, `src/api/api-failure.ts`),
nunca del texto. Un fetch que rechaza (sin red, DNS, timeout) es `offline`. El
401 lo resuelve el middleware (`src/api/auth-middleware.ts`): renueva el token
una vez y, si falla, cierra la sesión; ninguna pantalla lo muestra.

| Status        | `kind`         | Qué ve el conductor al cargar (`reasonFor`)                       |
| ------------- | -------------- | ----------------------------------------------------------------- |
| sin respuesta | `offline`      | "No signal. Check your connection."                               |
| 400           | `rejected`     | "Something in the request was not accepted. Contact the office."  |
| 403           | `forbidden`    | "Your account cannot see this. Contact the office."               |
| 404           | `not-found`    | La razón de la pantalla; por defecto "It is no longer available." |
| 429           | `rate-limited` | "Too many tries. Wait a moment, then try again."                  |
| otro          | `server`       | "TruckConnect did not respond. Try again in a moment."            |

Una lectura falla como "Could not load <tema>. <razón>" con "Try again" donde la pantalla ya usa `LoadError` (Home, orden, Fatigue). Compliance, perfil (cuenta, camión y stats), notificaciones e incidentes todavía muestran un texto fijo con "Check your connection." para todo error; la tabla lo indica fila por fila. En un
envío (POST/PATCH que cambia algo) un 400 muestra el `message` del back si
trae uno, y si no un texto de la acción (p. ej. "Something went wrong. Try
again."). Eso es lo que significa "mensaje del 400" en la tabla siguiente.
Las columnas de errores omiten el 401, salvo en `POST /auth/login`, donde significa credenciales incorrectas.

## Endpoints

Sin etiqueta neutra para un enum significa que la app no lo muestra.

### Sesión

| Endpoint             | Lo usa                           | Campos que lee                                                                                            | Enums                                                    | Errores                                                                                                                                                                                                                                                                                                                                                                                                                                 | Hueco |
| -------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `POST /auth/login`   | Sign in (`src/auth/sign-in.ts`)  | `accessToken`, `refreshToken`                                                                             |                                                          | 400 y 401: "Incorrect email or password, or the account is not active"; 429: "Too many attempts, try again in a moment"; 403 y otro status: "Could not sign in. TruckConnect did not respond. Try again in a moment."; sin red: "Could not sign in. No signal. Check your connection."; un rol que no es conductor: "This app is for TruckConnect drivers only"; un fallo de `/auth/me` durante el ingreso muestra el texto de servidor |       |
| `POST /auth/refresh` | Middleware, `refresh-session.ts` | `accessToken`, `refreshToken`                                                                             |                                                          | cualquier fallo cierra la sesión sin mensaje por endpoint                                                                                                                                                                                                                                                                                                                                                                               |       |
| `POST /auth/logout`  | Sign out, `sign-out.ts`          | nada (204)                                                                                                |                                                          | el fallo no frena el cierre local                                                                                                                                                                                                                                                                                                                                                                                                       |       |
| `GET /auth/me`       | `use-current-account`, Sign in   | `id`, `role`, `status`, `fullName`, `email`, `phone`, `emergencyContact`, `licenceClass`, `licenceNumber` | `role` (solo DRIVER entra), `status` (solo ACTIVE entra) | 400, 403, 429: en Profile, "Could not load your profile. Check your connection."; 404 no documentado                                                                                                                                                                                                                                                                                                                                    |       |

### Órdenes y run activo

| Endpoint                           | Lo usa                                                 | Campos que lee                                                   | Enums                                  | Errores                                                                                                                                                                                                                                                                      | Hueco |
| ---------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `GET /orders`                      | Home / Today, run activo (`orders/queries.ts`)         | `items`, `total`, pickup y delivery, ventana de pickup, `status` | `OrderStatus`, neutra "Status unknown" | 400, 403, 404, 429: "Could not load your orders. <razón>"; `total` > 100 avisa en vez de mostrar una lista cortada                                                                                                                                                           |       |
| `GET /orders/{id}`                 | Detalle de orden, `accept-and-start`                   | la orden completa, `events`                                      | `OrderStatus`, neutra "Status unknown" | 403 y 404: "This order is no longer assigned to you"; 400, 429: razón común                                                                                                                                                                                                  |       |
| `POST /orders/{id}/accept`         | `accept-and-start.ts`                                  | nada                                                             |                                        | 400, 403, 404: el `message` del back o "Something went wrong. Try again."; 429: "Too many attempts, try again in a moment". "This order is no longer available to accept." sale de la lectura previa de la orden (estado distinto de ASSIGNED o ACCEPTED), no de este pedido |       |
| `POST /orders/{id}/reject`         | `reject-order.ts`                                      | nada                                                             |                                        | 400, 403, 404: el `message` del back o "Something went wrong. Try again."; 429: "Too many attempts, try again in a moment"                                                                                                                                                   |       |
| `POST /orders/{id}/status`         | `accept-and-start.ts`, cola (`order-status-sender.ts`) | `status` devuelto                                                | `OrderStatus`                          | directo (`accept-and-start`): 400, 403, 404: el `message` del back o "Something went wrong. Try again."; desde la cola: 429 reintenta, y si la orden ya no se puede leer, "This order is no longer available. Your last changes were not sent."                              | 6     |
| `POST /orders/{id}/pod/upload-url` | `pod/send-pod.ts`                                      | URL prefirmada y `fileKey`                                       | `mimeType` del archivo                 | 400, 403, 404: el envío es rechazado y el POD vuelve a borrador con su aviso (sin mensaje del back); 401, 429, 5xx y sin red: queda en cola y reintenta, sin texto propio                                                                                                    |       |
| `POST /orders/{id}/pod`            | `pod/send-pod.ts`                                      | nada                                                             |                                        | 400: el POD vuelve a borrador con su aviso; 403/404: la orden ya no es suya; 401, 429, 5xx y sin red: queda en cola y reintenta, sin texto propio                                                                                                                            | 6     |
| `GET /tracking/order/{id}/eta`     | Orden activa (`orders/queries.ts`)                     | `etaMinutes`, `etaAt`, `distanceRemainingKm`                     | `source` no se muestra                 | 400, 403, 404, 429: el ETA no se muestra y la pantalla sigue                                                                                                                                                                                                                 | 7     |
| `POST /tracking/location`          | GPS en background (`tracking/send-location.ts`)        | nada                                                             |                                        | nunca hay mensaje en pantalla; sin red, 401, 429 o 5xx: se guarda la última posición y se reenvía después; otro 4xx (400, 403, 404): se registra en el log y se descarta                                                                                                     | 1     |

### Fatiga

| Endpoint                    | Lo usa                            | Campos que lee                                                                             | Enums                                                | Errores                                                                                                                                               | Hueco |
| --------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `GET /fatigue/status`       | Fatigue, regla de aceptar         | `state`, `hoursWorked`, `hoursRemaining`, `breakMinutes`, `nextBreakDueAt`, `dayStartedAt` | `FatigueState`, neutra "Status unknown" en el anillo | 400, 403, 429: "Could not load your hours. <razón>"                                                                                                   |       |
| `GET /fatigue/events`       | Timeline de Fatigue               | `type`, `occurredAt`                                                                       | `FatigueEventType`                                   | 400, 403, 429: error de carga del timeline                                                                                                            |       |
| `GET /fatigue/week-summary` | Resumen semanal, regla de aceptar | horas por día y total                                                                      |                                                      | 400, 403, 429: error de carga del resumen                                                                                                             |       |
| `POST /fatigue/start-day`   | Fatigue, `accept-and-start.ts`    | nada                                                                                       |                                                      | 400, 403: el `message` del back o "Something went wrong. Try again."; 429: "Too many attempts, try again in a moment"; sin red: aviso de sin conexión | 5     |
| `POST /fatigue/start-break` | Fatigue                           | nada                                                                                       |                                                      | igual que `start-day`                                                                                                                                 | 5     |
| `POST /fatigue/end-break`   | Fatigue                           | nada                                                                                       |                                                      | igual que `start-day`                                                                                                                                 | 5     |
| `POST /fatigue/end-day`     | Fatigue                           | nada                                                                                       |                                                      | igual que `start-day`                                                                                                                                 | 5     |

### Compliance, perfil y notificaciones

| Endpoint                                | Lo usa                          | Campos que lee                                                    | Enums                                  | Errores                                                                                                                                                        | Hueco |
| --------------------------------------- | ------------------------------- | ----------------------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `GET /compliance/documents`             | Documentos, banner de Home      | `docType`, `status`, `expiryDate`, `rejectionReason`, `vehicleId` | `DocType` (nombre propio), `DocStatus` | todo error: "Could not load your documents. Check your connection." (aún sin razón por `kind`)                                                                 |       |
| `POST /compliance/documents/upload-url` | `compliance/submit-document.ts` | URL prefirmada, `fileKey`                                         | `mimeType`                             | 400: mensaje del back o "The document couldn't be uploaded."; 429: "Too many requests. Try again shortly."; resto: "The document was not uploaded. Try again." |       |
| `POST /compliance/documents`            | `compliance/submit-document.ts` | nada                                                              |                                        | igual que `upload-url`; sin red: "The document was not uploaded. Check your connection and try again."                                                         |       |
| `GET /notifications`                    | Lista y campana                 | `id`, `title`, `body`, `read`, `sentAt`, `createdAt`              | `type` es texto libre                  | todo error: "Could not load your notifications. Check your connection." (aún sin razón por `kind`)                                                             | 2, 8  |
| `PATCH /notifications/{id}/read`        | Lista                           | nada                                                              |                                        | se deshace el cambio y se muestra "Couldn't mark it as read. Try again."                                                                                       |       |
| `PATCH /notifications/read-all`         | Lista                           | nada                                                              |                                        | se deshace el cambio y se muestra "Couldn't mark them all as read. Try again."                                                                                 |       |
| `GET /drivers/{id}/stats`               | Perfil                          | `hoursWorked`, `totalOrders`                                      | `period` (la app pide `month`)         | todo error: "Could not load your stats. Check your connection."                                                                                                |       |
| `GET /vehicles`                         | Perfil, tarjeta del camión      | `registrationNumber`, `make`, `model`, `type`                     | `TruckType`                            | todo error: "Could not load your vehicle. Check your connection."; la sección de documentos dice "Your vehicles could not be loaded."                          |       |

### Incidentes

| Endpoint                     | Lo usa                                   | Campos que lee                                               | Enums                                                           | Errores                                                                                                                                     | Hueco |
| ---------------------------- | ---------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `GET /incidents`             | My incidents (`incidents/list-query.ts`) | `id`, `title`, `reason`, `status`, `createdAt`, `redactedAt` | `IncidentReason`, `IncidentStatus`; neutra para uno desconocido | todo error: "Could not load your reports. Check your connection."                                                                           |       |
| `GET /incidents/{id}`        | Detalle                                  | todos los campos, `evidence`, `redactedAt`                   | `IncidentReason`, `IncidentStatus`                              | todo error: "Could not load this report. Check your connection."                                                                            |       |
| `POST /incidents/upload-url` | `incidents/send-incident.ts`             | URL prefirmada, `fileKey`                                    | `mimeType`                                                      | 400, 403, 404: el `message` del back o "The report was not accepted."; 401, 429, 5xx y sin red: queda en cola y reintenta, sin texto propio |       |
| `POST /incidents`            | `incidents/send-incident.ts`             | nada                                                         |                                                                 | 400: el reporte vuelve a borrador con su aviso; 403/404: igual que 400; 401, 429, 5xx y sin red: queda en cola                              |       |

## Excepciones de `fetch`

Todo pedido al back pasa por el cliente generado (`src/api/client.ts`). La
regla `no-restricted-globals` de `eslint.config.js` prohíbe `fetch` en
cualquier otro archivo; `src/api/lint-guards.test.ts` lo prueba. Las únicas
excepciones:

| Archivo                               | Por qué                                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/api/client.ts`                   | El cliente generado (`openapi-fetch`) es quien llama a `fetch`.                                            |
| `src/uploads/presigned-upload.ts`     | Subida a la URL prefirmada de R2: no es el back, no lleva el token y su respuesta no es de `openapi.json`. |
| `src/uploads/pick-file.web.ts`        | Web: lee el archivo local elegido (`blob:`).                                                               |
| `src/uploads/read-file.web.ts`        | Web: lee un archivo local.                                                                                 |
| `src/pod/pod-files.web.ts`            | Web: lee los archivos locales del POD.                                                                     |
| `src/incidents/incident-files.web.ts` | Web: lee la evidencia local del incidente.                                                                 |

## Huecos que encontró la auditoría

Los huecos 1 a 6 ya estaban en `docs/plan-maestro.md`. Los nuevos, que se
anotan allí sin inventar campos ni endpoints:

- **7.** `GET /tracking/order/{id}/eta` documenta "null if untrackable" pero su
  respuesta no se tipa como nula; la app lee el cuerpo como `Eta | null` por
  fuera del tipo generado.
- **8.** `NotificationResponseDto.type` es texto libre y `metadata` un objeto
  sin forma. La app no puede dar una etiqueta neutra ni abrir la pantalla de
  destino de una notificación a partir de ellos.
