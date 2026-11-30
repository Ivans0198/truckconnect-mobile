# Quickstart: validar el POD

Cómo comprobar que la épica funciona. Los tipos están en
[data-model.md](./data-model.md), los endpoints en
[contracts/api-usage.md](./contracts/api-usage.md), las rutas en
[contracts/routes.md](./contracts/routes.md) y el POD en la cola en
[contracts/pod-queue.md](./contracts/pod-queue.md).

## Requisitos

- `pnpm install --frozen-lockfile`
- E2 mergeada (orden activa, cola offline, seguimiento) y el helper de
  subidas de E5.
- Para el emulador: un dev build nuevo (`pnpm android`), porque E3 suma
  `expo-camera` y su config plugin.

## Checks automáticos (los mismos del Stop gate)

```bash
pnpm test        # jest + Testing Library + msw
pnpm lint        # cero warnings
pnpm typecheck
pnpm e2e         # Playwright + axe sobre Expo web
```

Qué tienen que probar, por historia:

| Historia | Prueba                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| US1      | "Complete delivery" abre el paso 1; explicación previa al permiso; permiso negado con "Open settings"; captura → vista previa → "Retake" y "Use photo"; foto grande rechazada; X con "Discard this delivery?"; reanudar en el paso guardado                                                                                                                                                                                                                                                                                           |
| US2      | Foto con hora y suburbio; "Clear"; firma vacía y nombre corto bloquean con su mensaje; límites 120 y 100; "Retake" conserva lo cargado; fila de ubicación cerca, lejos y sin posición                                                                                                                                                                                                                                                                                                                                                 |
| US3      | Resumen con "Arrived", "Unloaded", "Signed by", "Role", pallets y ganancia; notas con tope de 1000; un toque = dos `upload-url`, dos `PUT`, un `POST /pod` con el cuerpo esperado; "Delivery complete" y Home con la orden "Delivered"; rechazo 400/403/404 con mensaje y sin reintento; URL vencida renovada                                                                                                                                                                                                                         |
| US4      | Sin red: encola, "Saved. It will sync when you're back online", Home con "Pending sync" y sin seguimiento; error 5xx/429 al enviar con red: encola; drenado: AT_DELIVERY pendiente sale primero; una foto ya subida no se sube de nuevo; éxito borra archivos; rechazo con la orden en AT_DELIVERY: vuelve al paso 3 con todo cargado; rechazo con la orden cancelada o reasignada: borrador guardado 7 días y borrado solo al vencer; cerrar el aviso no borra nada; POD que ya entró cuenta como hecho; persistencia tras reiniciar |

En Playwright (`tests/pod.spec.ts`): los tres pasos en los dos viewports del
proyecto, con la cámara web sustituta y la firma dibujada con el mouse, más
axe sin violaciones.

## En el emulador (una persona)

```bash
pnpm android        # dev build nuevo, sin EXPO_PUBLIC_API_URL (mocks)
pnpm e2e:android    # corre .maestro/, incluidos pod.yaml y pod-offline.yaml
```

A mano, una vez:

1. Con la orden de prueba en AT_DELIVERY, "Complete delivery" pide la cámara
   después de la explicación. Tomar la foto con la cámara virtual.
2. Firmar con el dedo, escribir un nombre y confirmar. Ver "Delivery complete"
   y Home con la orden "Delivered".
3. Repetir con modo avión: Home muestra "Pending sync" y la franja de
   seguimiento desaparece. Cerrar la app, abrirla, quitar el modo avión: la
   marca desaparece sola.
4. Empezar otro POD, tomar la foto y cerrar la app desde recientes. Al volver a
   "Complete delivery" retoma en el paso 2.

Ningún flujo de Maestro se da por pasado sin haberlo corrido.
