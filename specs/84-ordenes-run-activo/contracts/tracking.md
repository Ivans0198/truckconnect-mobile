# Seguimiento de ubicación

`src/tracking/` (FR-026 a FR-031). Nativo con `expo-location` y
`expo-task-manager`; en web, archivos `.web.ts` que no hacen nada y responden
`"unavailable"`.

## Interfaz

```ts
startTracking(order: { id: string; orderNumber: string }): Promise<void>;
stopTracking(): Promise<void>;           // también borra la posición pendiente
useTrackingSync(): void;                 // en app/(tabs)/_layout.tsx (R9)
getTrackingPermission(): Promise<TrackingPermission>;
requestTrackingPermission(): Promise<TrackingPermission>; // primer plano y después segundo plano
lastKnownLocation(): LocationPayload | null;              // para POST /orders/{id}/status
```

## La tarea

- Nombre: `TRACKING_TASK = "truckconnect-location"`, definida en
  `src/tracking/location-task.ts` e importada desde `index.js`.
- Recibe `{ locations }`: `pickLatestFix` → `toLocationPayload` →
  `POST /tracking/location`. Si no hay red o el envío falla con `retry`, guarda
  la posición como pendiente (reemplaza a la anterior). Un `rejected` (4xx) se
  registra en consola y no se reintenta.
- Antes de mandar una nueva, si hay una pendiente más vieja, se descarta: solo
  viaja la más reciente (aclaración 1).
- Al volver la red (R5), se manda la pendiente si el seguimiento sigue
  corriendo.
- Cambio de modo (`trackingModeFor`): si cambia, reinicia las actualizaciones
  con las opciones del modo nuevo.

## Opciones

| Modo         | `accuracy` | `timeInterval` | `distanceInterval` |
| ------------ | ---------- | -------------- | ------------------ |
| `moving`     | Balanced   | 15 s           | 50 m               |
| `stationary` | Balanced   | 2 min          | 50 m               |

`foregroundService`: título "TruckConnect tracking", cuerpo "Order
<orderNumber>", color `colors.primary`. `pausesUpdatesAutomatically: false`.
`showsBackgroundLocationIndicator: true` (iOS).

## `app.json`

```json
[
  "expo-location",
  {
    "locationWhenInUsePermission": "TruckConnect shares your location with dispatch while you're on an order.",
    "locationAlwaysAndWhenInUsePermission": "TruckConnect keeps sharing your location while you drive an order, even with the app in the background.",
    "isAndroidBackgroundLocationEnabled": true,
    "isAndroidForegroundServiceEnabled": true
  }
]
```

Cambiar `app.json` exige un dev build nuevo: el PR de US5 lo avisa.
