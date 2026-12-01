# Uso del contrato: Incidentes

Solo estos endpoints, con el cliente tipado de `src/api/client.ts`. Todo
tipo sale de `src/api/schema.d.ts`. Todos llevan el Bearer, salvo el `PUT` a
la URL prefirmada.

| Endpoint                     | Cuándo                                   | Cuerpo / parámetros                                                                                                           | Respuestas que la app trata                                                                        |
| ---------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `POST /incidents/upload-url` | Por cada archivo, al enviar              | `{ mimeType, fileSizeBytes }`                                                                                                 | 201 `{ uploadUrl, fileKey, expiresInSeconds }`; 429 y 5xx reintento; otro 4xx rechazo              |
| `PUT <uploadUrl>`            | Después de cada URL                      | Los bytes, `Content-Type` del archivo, **sin** `Authorization`                                                                | 2xx ok; URL vencida: pedir otra (`uploadWithPresignedUrl`)                                         |
| `POST /incidents`            | Después de subir todo                    | `title`, `reason`, `reasonOther` solo con `OTHER`, `description`, `orderId` si hay, `evidence[]` si hay. **Nunca** `driverId` | 201 `IncidentResponseDto`; 400/403/404 rechazo con `ApiErrorDto.message`; 401, 429 y 5xx reintento |
| `GET /incidents`             | "My incidents"                           | `page` y `limit` (20) **siempre**. Sin `driverId`, sin filtros                                                                | 200 página; error con "Try again"                                                                  |
| `GET /incidents/{id}`        | Detalle; de nuevo si un enlace venció    | `id`                                                                                                                          | 200 con `evidence[].downloadUrl`; 403/404 "This report isn't available"; otro error "Try again"    |
| `GET /orders`                | Selector "Order" (consulta de hoy de E2) | La de Home, sin cambios                                                                                                       | La lista falla: el selector ofrece solo "No order" y la orden por defecto                          |

No se usan: `PATCH /incidents/{id}/status` y `PATCH /incidents/{id}/legal-hold`
(son del panel).
