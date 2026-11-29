# Rutas: Órdenes y run activo

| Ruta                  | Archivo                             | Presentación                         | Qué compone                                                              |
| --------------------- | ----------------------------------- | ------------------------------------ | ------------------------------------------------------------------------ |
| `/` (pestaña Home)    | `app/(tabs)/(home)/index.tsx`       | pestaña, raíz del Stack de Home      | `HomeScreen`: `HomeHeader`, `ComplianceBanner`, `DayCard`, `TodayOrders` |
| `/active/[id]`        | `app/(tabs)/(home)/active/[id].tsx` | Stack de Home, con barra de pestañas | `ActiveOrderScreen`                                                      |
| `/orders/[id]`        | `app/orders/[id]/index.tsx`         | Stack raíz, sin barra, con volver    | `OrderDetailScreen`                                                      |
| `/orders/[id]/reject` | `app/orders/[id]/reject.tsx`        | modal                                | `RejectOrderForm`                                                        |
| `/orders/[id]/pod`    | `app/orders/[id]/pod.tsx`           | Stack raíz                           | `PodPlaceholder` (E3 lo reemplaza)                                       |

- `app/(tabs)/index.tsx` se mueve a `app/(tabs)/(home)/index.tsx`, con
  `app/(tabs)/(home)/_layout.tsx` (Stack sin encabezado). La pestaña pasa a
  llamarse `(home)` en `app/(tabs)/_layout.tsx` y en `TAB_ICONS` de
  `src/navigation/tab-bar.tsx`. El título sigue siendo "Home". La URL `/` no
  cambia.
- Las rutas `orders/[id]/*` se declaran en el `Stack` de `app/_layout.tsx`,
  dentro del `Stack.Protected` de la sesión.
- Redirecciones (US2 escenario 18): el detalle de una orden en curso hace
  `router.replace("/active/<id>")`; la orden activa de una orden ASSIGNED hace
  `router.replace("/orders/<id>")`. Una orden cancelada, o que responde 403 o
  404, muestra "This order is no longer assigned to you" y vuelve a Home.
- Después de "Accept & Start": `router.replace("/active/<id>")`, para que
  "volver" desde la orden activa vaya a Home y no al detalle.
- Después de rechazar: `router.dismissTo("/")`.
- "Complete delivery": `router.push("/orders/<id>/pod")`.
- El POD de E3 reemplaza `app/orders/[id]/pod.tsx` sin cambiar la ruta.
