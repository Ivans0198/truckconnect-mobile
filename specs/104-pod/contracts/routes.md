# Rutas del POD

`app/` solo compone; las pantallas viven en `src/pod/`.

| Ruta                         | Archivo                             | Compone                | Notas                                                                                             |
| ---------------------------- | ----------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------- |
| `/orders/{id}/pod`           | `app/orders/[id]/pod/index.tsx`     | `PodEntry`             | Sin borrador va a `photo`; con borrador, al paso guardado. Fuera de AT_DELIVERY muestra el estado |
| `/orders/{id}/pod/photo`     | `app/orders/[id]/pod/photo.tsx`     | `PodPhotoScreen`       | Paso 1. Fondo oscuro, `StatusBar` clara                                                           |
| `/orders/{id}/pod/signature` | `app/orders/[id]/pod/signature.tsx` | `PodSignatureScreen`   | Paso 2. Sin foto en el borrador, `replace` a `photo`                                              |
| `/orders/{id}/pod/confirm`   | `app/orders/[id]/pod/confirm.tsx`   | `PodConfirmScreen`     | Paso 3. Sin foto o firma, `replace` al paso que falta. Al terminar muestra `PodSuccess`           |
| (layout)                     | `app/orders/[id]/pod/_layout.tsx`   | `Stack` sin encabezado | El root `_layout.tsx` cambia `orders/[id]/pod` por esta carpeta, dentro de `Stack.Protected`      |

- La entrada sigue siendo la de E2: `router.push(`/orders/${id}/pod`)` desde
  "Complete delivery". `PodPlaceholder` y `app/orders/[id]/pod.tsx` se borran.
- Navegación dentro del flujo:
  - "Use photo" → `push` a `signature`; "Complete delivery" (paso 2) → `push` a
    `confirm`.
  - "Retake" (paso 2) → `back` si el anterior es `photo`; si no, `replace`.
    "← Edit signature" igual con `signature`.
  - X → `DiscardDialog`; "Discard" → `dismissTo` la orden activa
    (`/active/{id}`).
  - "Back to Home" de `PodSuccess` → `dismissTo("/")`.
- El botón atrás de Android vuelve un paso y desde el paso 1 actúa como la X.
