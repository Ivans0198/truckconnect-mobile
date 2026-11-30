# Endpoints que usa E3

Todos con el cliente tipado de `src/api/client.ts` (con el middleware de
sesión). Ningún otro path ni campo: si no está en `docs/openapi.json`, no
existe.

| Endpoint                           | Para qué                                            | Historia | Quién lo llama                          |
| ---------------------------------- | --------------------------------------------------- | -------- | --------------------------------------- |
| `POST /orders/{id}/pod/upload-url` | URL prefirmada para la foto y para la firma         | US3, US4 | `sendPod`, vía `uploadWithPresignedUrl` |
| `PUT <uploadUrl>`                  | Subir el archivo directo a R2, sin `Authorization`  | US3, US4 | `uploadWithPresignedUrl` (E5)           |
| `POST /orders/{id}/pod`            | Registrar el POD; el back pasa la orden a DELIVERED | US3, US4 | `sendPod`                               |
| `GET /orders/{id}`                 | Estado de la orden (FR-003, R11) y "ya entró" (R8)  | todas    | `useOrder` de E2 y `pod-sender`         |

Sin cambios, lo que E2 ya lee: `GET /orders` (Home), `GET /auth/me` (el
`driverId` del borrador y de la cola).

## Detalles del contrato que importan

- `POST /orders/{id}/pod/upload-url` recibe `{ asset: "photo" | "signature",
mimeType: "image/jpeg" | "image/png" | "image/webp", fileSizeBytes }`, con
  `fileSizeBytes` entre 1 y 10 485 760. Responde 201 con `{ uploadUrl,
fileKey, expiresInSeconds }`. Una URL vencida se pide de nuevo (lo hace el
  helper de E5).
- `POST /orders/{id}/pod` recibe `CreatePodDto`: `photoKey`, `signatureKey` y
  `signedByName` (2 a 120) obligatorios; `signedByRole` (hasta 100), `notes`
  (hasta 1000) y `location` (`LocationDto`) opcionales. Los opcionales vacíos
  no se mandan. Responde 200 con la orden (`OrderResponseDto`) en DELIVERED y
  su `pod`.
- No hay campo de hora en `CreatePodDto`: `photoUploadedAt` y `signedAt` los
  pone el back al recibir el registro (hueco 6 del plan maestro, R17).
- La app no manda `POST /orders/{id}/status` con DELIVERED: lo hace el
  registro del POD.
- Errores: 400, 401, 403, 404 y 429 con `ApiErrorDto`. 401, 429 y 5xx se
  reintentan; 400, 403 y 404 son rechazo (R6, R8).
