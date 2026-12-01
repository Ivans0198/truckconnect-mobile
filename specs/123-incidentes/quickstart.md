# Quickstart: validar los incidentes

Cómo comprobar que la épica funciona. Los tipos están en
[data-model.md](./data-model.md), los endpoints en
[contracts/api-usage.md](./contracts/api-usage.md), las rutas en
[contracts/routes.md](./contracts/routes.md) y el incidente en la cola en
[contracts/incident-queue.md](./contracts/incident-queue.md).

## Requisitos

- `pnpm install --frozen-lockfile`
- E2, E3 y E5 mergeadas: cola offline con `patch`, helper de subidas y
  selectores de archivos.
- Para el emulador alcanza con el dev build actual: la épica no suma
  dependencias nativas ni cambia `app.json`.
- Para probar otro plazo de vencimiento, definir
  `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS` antes de arrancar Metro o el
  build (por ejemplo `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS=1 pnpm android`).
  Sin definirla, el plazo es 15 días.

## Checks automáticos (los mismos del Stop gate)

```bash
pnpm test        # jest + Testing Library + msw
pnpm lint        # cero warnings
pnpm typecheck
pnpm e2e         # Playwright + axe sobre Expo web
```

Qué tienen que probar, por historia:

| Historia     | Prueba                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundational | `laneOf` (incidente con y sin orden, POD y cambio de estado); un incidente rechazado no saca de la cola un cambio de estado de su orden; un cambio de estado en reintento no frena un incidente; `applyPendingChanges` ignora incidentes; avisos `order` e `incident` con su clave; los tests de E2 y E3 siguen verdes sin tocarlos; `validateIncidentForm` (límites, recorte, `reasonOther` solo con `OTHER`, sin `driverId`, sin `orderId` con "No order"); `validateEvidenceFile` (tipo, 10 MB, el sexto archivo); `resolveDraftRetentionDays` (vacío, 0, negativo, decimal y texto dan 15; "30" da 30); `daysUntilDeletion` y `deletionTextOf`; `purgeExpiredIncidentDrafts`; rótulos y `reasonTextOf` con `null` |
| US1          | Botón en Home con y sin orden en curso; botón en la orden en curso preelige la orden; selector de motivos con los once; "Other" aparece y su texto se borra al cambiar; errores por campo y contadores; "Take photo" con explicación previa y permiso negado; "Choose file" con PDF; tipo o tamaño rechazado; tope de 5 con "3 of 5" y "Maximum 5 files"; un toque = un `upload-url` y un `PUT` por archivo y un `POST /incidents` con el cuerpo esperado; "Report sent. The office has been notified" y detalle; URL vencida renovada; 400/403/404 con el mensaje y el formulario intacto; "Discard this report?"                                                                                                    |
| US2          | Fila "My incidents" en el perfil; primera página de 20 con título, motivo, fecha en Melbourne y estado; segunda página al llegar al final; vacío con "Report incident"; error con "Try again"; fila redactada "Details cleared"; "Other reason" como motivo; tirar para recargar                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| US3          | Detalle con estado, campos, "Reviewed" y "Solved"; foto en grande; PDF abierto con el visor; aviso de retención en uno redactado; no encontrado con vuelta a la lista; error con "Try again"; ninguna acción de editar o borrar                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| US4          | Sin red: encola, "Saved. It will send when you're back online", fila "Pending sync"; 5xx y 429 con red: encola; drenado: sube lo que falta, registra, borra la carpeta; un archivo ya subido no se sube de nuevo; persistencia tras reiniciar y tras logout                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| US5          | Rechazo desde la cola: aviso en Home y en la lista (con los días que faltan), fila "Not sent" con "Deleted in N days", "Open report" y la fila abren el formulario con todo cargado; cerrar el aviso no borra nada; enviar o descartar borra el borrador; un cambio de estado de la misma orden sigue en la cola; al abrir la app o volver al frente se borran los vencidos con su evidencia, menos el abierto en el formulario; con otro plazo configurado se cuenta con ese                                                                                                                                                                                                                                         |

En Playwright (`tests/incident-report.spec.ts`, `tests/my-incidents.spec.ts`
y `tests/incident-detail.spec.ts`), con `page.route` y una captura por
estado en cada viewport: formulario vacío, con errores, con "Other", con
evidencia y con el tope; lista con reportes, vacía, con "Pending sync" y
"Not sent", y con error; detalle normal, redactado, con PDF y no encontrado.
Más el botón de Home, la fila del perfil y el botón de la orden en curso. axe
sin violaciones.

## En el emulador (una persona)

```bash
pnpm android        # dev build, sin EXPO_PUBLIC_API_URL (mocks)
pnpm e2e:android    # corre .maestro/, incluidos incident-report.yaml e incident-offline.yaml
```

A mano, una vez:

1. Desde Home, "Report incident": elegir "Other", escribir un motivo, cambiar a
   "Load damage" y comprobar que el texto se fue.
2. Tomar una foto (explicación y permiso), adjuntar un PDF, enviar. Ver
   "Report sent" y el detalle con la foto.
3. Con modo avión, otro reporte: "Saved..." y la fila "Pending sync". Cerrar
   la app, abrirla, quitar el modo avión: la fila pasa a "Open".
4. Con `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS=1`, provocar un rechazo: con
   modo avión, un reporte cuyo título empieza con "Reject test" (los mocks del
   dev build lo responden con 400); quitar el modo avión: la fila "Not sent" dice "Deleted in
   1 day". Adelantar el reloj del emulador dos días y volver a la app: la fila
   y la carpeta del reporte desaparecen.
5. En el perfil, "My incidents": el reporte redactado de los mocks dice
   "Details cleared" y su detalle muestra el aviso de retención.

Ningún flujo de Maestro se da por pasado sin haberlo corrido.
