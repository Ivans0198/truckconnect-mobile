# Quickstart: validar Órdenes y run activo

Cómo comprobar que la épica funciona. Los tipos están en
[data-model.md](./data-model.md), los endpoints en
[contracts/api-usage.md](./contracts/api-usage.md), las rutas en
[contracts/routes.md](./contracts/routes.md), la cola en
[contracts/offline-queue.md](./contracts/offline-queue.md) y el seguimiento en
[contracts/tracking.md](./contracts/tracking.md).

## Requisitos

- `pnpm install --frozen-lockfile`
- E1, E4 y E5 mergeadas (sesión, regla de aceptar, `HomeHeader`,
  `ComplianceBanner`).
- Para el emulador: un dev build nuevo (`pnpm android`), porque E2 suma
  `expo-network`, `expo-location`, `expo-task-manager` y `expo-battery`, y el
  config plugin de `expo-location`.

## Checks automáticos (los mismos del Stop gate)

```bash
pnpm test        # jest + Testing Library + msw
pnpm lint        # cero warnings
pnpm typecheck
pnpm e2e         # Playwright + axe sobre Expo web, puerto 3741
```

Qué tienen que probar, por historia:

| Historia     | Prueba                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundational | `lifecycle`: siguiente paso y texto de cada estado, `isAtOrAfter`. `formatAud`, `formatTimeWindow`, `formatCountdown`. Las queries de órdenes lanzan ante un no-2xx y ante `total > limit`                                                                                                                                                                                                                                                                                                                      |
| US1          | `buildTodayList` (une hoy y en curso sin repetir, orden por pickup, "Next up", entregada, cancelada, orden de ayer en curso). `dayCardFor` en cada forma. Home: "Ready to start" con cantidad y primer pickup, "Start Day" con espera y error, sin órdenes con "Start Day" igual, tarjeta en curso y próxima, vacío, esqueleto, error con "Try again", tocar una tarjeta abre detalle u orden activa                                                                                                            |
| US2          | Detalle con todos los datos y filas opcionales ausentes, cuenta regresiva con reloj fijo, ventana abierta y cerrada, "Navigate" y teléfono con `Linking` simulado. `acceptAndStart`: con día empezado, sin día, falla en cada paso y reintento desde el que falló, sin red no llama a nada. Disponibilidad: bloqueado con motivos, "checking", "Finish your current order first". Rechazo: motivos, "Other" con 2, 3, 500 y 501 caracteres, vuelve a Home. Explicación previa al permiso con el módulo simulado |
| US3          | Cada estado con su texto, parada y botón; avanzar manda el siguiente estado con la última posición; doble toque manda uno solo; ETA presente y `null`; "Today's progress" con horas de Melbourne; sección de fatiga; "Complete delivery" lleva al POD; rechazo del back con orden cancelada vuelve a Home                                                                                                                                                                                                       |
| US4          | Sin red (msw con error de red y `onlineManager` en offline): el paso avanza local, "Pending sync" con cantidad; al volver la red se mandan en orden; 429 y 5xx reintentan con fake timers; 4xx definitivo saca ese y los siguientes de la orden y avisa; paso repetido sin aviso; persistencia (escribir, recargar el store, seguir pendiente); "Today's progress" con la hora del toque mientras está pendiente y la del back después; otro conductor no drena; aviso del logout con la cantidad               |
| US5          | `pickLatestFix`, `toLocationPayload` (rangos, batería, sin nulos), `trackingModeFor` (4:59 y 5:00 detenido, sale del radio). La tarea con un lote manda solo la más reciente; sin red guarda una y la reemplaza; al volver la red la manda; `stopTracking` la borra. `useTrackingSync` arranca, para y reanuda. La franja "TruckConnect tracking". Permiso negado: la orden se acepta y aparece "Open settings". Fila "Background location" con "On" y "Off", y tocarla abre los ajustes                        |

## A mano en Expo web

```bash
pnpm exec expo start --web --port 3741
```

Expo web no tiene GPS en segundo plano: la franja de seguimiento no aparece y
la fila del perfil dice "Off". Lo demás se ve igual que en el teléfono.

## En el emulador (lo hace una persona)

Sin `EXPO_PUBLIC_API_URL`, el dev build responde desde `src/mocks`, con el
conductor `driver@truckconnect.test`.

```bash
pnpm android          # instala el dev build nuevo
pnpm e2e:android      # corre .maestro/, incluidos order-accept, offline-queue y orders-run
```

| Flujo                         | Qué comprueba                                                                                                                                              |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.maestro/order-accept.yaml`  | Detalle, "Accept & Start", explicación y diálogo de ubicación, llega a la orden activa                                                                     |
| `.maestro/orders-run.yaml`    | Start Day, detalle, "Accept & Start", explicación y diálogo de ubicación, notificación y franja "TruckConnect tracking", avanzar hasta "Complete delivery" |
| `.maestro/offline-queue.yaml` | Modo avión, avanzar un paso, "Pending sync", quitar modo avión, el aviso desaparece                                                                        |

## Fuera de esta épica

La verificación en dispositivo del plan maestro (GPS manejando de verdad, modo
avión de punta a punta con POD, batería en una jornada) se hace después de E3.
