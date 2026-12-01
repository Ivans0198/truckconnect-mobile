# Rutas: Incidentes

Las rutas solo componen pantallas de `src/incidents/`.

| Ruta              | Archivo                   | Pantalla               | Parámetros                                                   |
| ----------------- | ------------------------- | ---------------------- | ------------------------------------------------------------ |
| `/incidents/new`  | `app/incidents/new.tsx`   | `ReportIncidentScreen` | `orderId?` (preelige la orden), `draft?` (abre un rechazado) |
| `/incidents`      | `app/incidents/index.tsx` | `MyIncidentsScreen`    | (ninguno)                                                    |
| `/incidents/[id]` | `app/incidents/[id].tsx`  | `IncidentDetailScreen` | `id` del back                                                |

Se registran en el `Stack` de `app/_layout.tsx`, como `documents/new`.

Entradas:

| Desde                               | Control                         | Va a                          |
| ----------------------------------- | ------------------------------- | ----------------------------- |
| Home (`src/orders/home-screen.tsx`) | Botón "Report incident"         | `/incidents/new`              |
| Home                                | Aviso `incident`, "Open report" | `/incidents/new?draft=<id>`   |
| Orden en curso                      | Botón "Report incident"         | `/incidents/new?orderId=<id>` |
| Perfil (`src/profile/`)             | Fila "My incidents"             | `/incidents`                  |
| "My incidents", estado vacío        | Botón "Report incident"         | `/incidents/new`              |
| "My incidents", fila del back       | La fila                         | `/incidents/<id>`             |
| "My incidents", fila "Not sent"     | La fila                         | `/incidents/new?draft=<id>`   |
| Formulario, registrado con red      | (automático, `router.replace`)  | `/incidents/<id>`             |
| Formulario, encolado                | (automático, `router.back`)     | Donde estaba                  |

Una fila "Pending sync" no navega: el reporte todavía no existe en el back.
Un `?draft=` que no existe (ya enviado o descartado) abre el formulario vacío.
