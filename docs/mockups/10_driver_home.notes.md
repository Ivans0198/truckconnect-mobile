# 10_driver_home: notes

These notes rule on **content**; the mockup rules on **style**
(`design-system.md`). "Queda" means: with the text and behavior the app has on
`main`, in the style of the mockup. Source: `specs/197-rediseno-visual/spec.md`,
"Elementos del boceto contra la app de hoy".

| Elemento del boceto | ¿Existe hoy? | Decisión |
| --- | --- | --- |
| Saludo "Good evening, Alex" | No: la cabecera dice "Home" | Se quita; queda "Home" |
| Fecha | Sí, sobre "Your day" | Queda |
| Botón rojo de incidente en la cabecera | Sí, como botón "Report incident" bajo los avisos | Queda como hoy, con su texto y en su lugar |
| Campana con punto de no leídos | Sí | Queda |
| Franja ámbar del documento por vencer | Sí: aviso de compliance, que al tocarlo abre Docs | Queda con su texto de hoy |
| Botón "Renew" dentro de la franja | No | Se quita |
| Tarjeta del día: "Ready to start", "N orders today", primera recogida, "Start Day" | Sí | Queda, como la tarjeta verde |
| "86 km Total distance" y "5h 20m Est. drive time" | No | Se quitan |
| Tarjeta de orden: "Next up", número, hora, recogida y entrega con dirección | Sí | Queda |
| "14 km" y "25 min" en la tarjeta de orden | No: hoy muestra pallets y kg | Se quitan; quedan pallets y kg |
| "See all" y la tarjeta "2 more orders" | No: hoy se listan todas las órdenes | Se quitan; se ven todas las órdenes, como hoy |
| Barra inferior con punto en Docs | Sí | Queda, como píldora flotante |

Lo que Home tiene y el boceto no dibuja, y se conserva: el título "Your day",
los avisos de incidentes, las otras formas de la tarjeta del día (orden
siguiente, orden en curso, día terminado), el error de "Start Day", el vacío
con "Refresh" y el estado "pending sync" de las tarjetas.
