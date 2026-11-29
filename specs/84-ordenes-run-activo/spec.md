# Feature Specification: Órdenes y run activo

**Feature Branch**: `spec-84`

**Created**: 2026-11-29

**Status**: Draft

**Input**: User description: "E2 Órdenes y run activo, según docs/plan-maestro.md" (épica E2: "Home / Today", "Order detail (pre-pickup)" y "Active order + tracking GPS" de `docs/PROMPT_MOBILE.md`, mockups `10_driver_home`, `11_driver_order_detail` y `03_driver_active_order`)

## Clarifications

### Session 2026-11-29

- Q: El back recibe una sola posición por pedido y le pone la hora de llegada (hueco 1 de `docs/plan-maestro.md`). ¿Qué hace la app con las posiciones atrasadas? → A: Manda solo la más reciente de cada lote; las anteriores se descartan. Cuando el back acepte lotes con hora de captura, otra spec agrega el resto.
- Q: Si el conductor toca "Accept & Start" sin haber tocado "Start Day", ¿qué hace la app? → A: Empieza el día por él: primero registra el inicio de jornada y después acepta. Sin red no hace nada (aceptar exige conexión y el inicio de jornada no se encola, hueco 5); si el inicio sale bien y la aceptación falla, el día queda empezado y el reintento solo acepta.
- Q: Mientras el conductor tiene una orden en curso, ¿puede aceptar otra? → A: No. "Accept & Start" de otra orden queda deshabilitado con "Finish your current order first" hasta que la actual se entregue o se cancele.
- Q: ¿Qué es la fila "Background location" en Preferences del perfil? → A: Muestra si el permiso de ubicación en segundo plano está dado ("On" u "Off") y al tocarla abre los ajustes del teléfono. No es un interruptor propio de la app ni pausa el seguimiento.
- Q: Al rechazar una orden, ¿cómo da el motivo el conductor? → A: Elige de una lista de motivos comunes ("Not enough hours left", "Vehicle issue", "Can't make the pickup window", "Personal reason") o toca "Other", que abre un campo de texto de 3 a 500 caracteres. El back recibe el texto del motivo.
- Q: Si el conductor no tiene órdenes hoy, ¿puede empezar el día desde Home? → A: Sí. La tarjeta del día dice "No orders today" y ofrece "Start Day" igual, sin confirmación; debajo va el estado vacío de la lista. El trabajo sin manejar (chequeo del camión, esperar una asignación) también cuenta horas HVNL, y la pestaña Fatigue ya lo permite.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Ver mi día y empezarlo desde Home (Priority: P1)

El conductor abre la app y Home le muestra su día: la fecha, una tarjeta
"Your day" con cuántas órdenes tiene hoy y dónde y a qué hora es el primer
pickup, y un botón grande "Start Day". Debajo está la lista "Today's orders":
una tarjeta por orden con su número, la hora de pickup, el suburbio y la
dirección de pickup y de entrega, los pallets y el peso. La próxima orden lleva
la etiqueta "Next up"; las demás, "Scheduled". Al tocar "Start Day" empieza la
jornada (el mismo evento de fatiga que la pestaña Fatigue) y la tarjeta cambia:
si hay una orden en curso, lleva a ella; si no, lleva a la próxima orden.

**Why this priority**: es la primera pantalla que ve el conductor cada mañana
y la puerta a todas sus órdenes. Sin ella no hay forma de llegar al detalle ni
a la orden activa.

**Independent Test**: con un back simulado que devuelve órdenes de hoy en
distintos estados, Home muestra la tarjeta del día, la lista ordenada con
"Next up" en la primera pendiente y, al tocar "Start Day", registra el inicio
de jornada y cambia el CTA.

**Acceptance Scenarios**:

1. **Given** el conductor no empezó el día y tiene 3 órdenes para hoy, **When** abre Home, **Then** ve la fecha en Melbourne ("Monday, 16 May"), "Your day", la tarjeta "Ready to start" con "3 orders today", "First pickup at 9:00 AM in Laverton North" y el botón "Start Day".
2. **Given** la lista tiene órdenes de hoy, **When** la ve, **Then** están ordenadas por inicio de la ventana de pickup; cada tarjeta muestra el número de orden, la hora de pickup en Melbourne, el suburbio y la dirección de pickup y de entrega, los pallets ("6 pallets") y el peso ("2,400 kg").
3. **Given** hay órdenes pendientes de hoy, **When** ve la lista, **Then** la primera que no está entregada ni cancelada lleva "Next up" y las otras pendientes, "Scheduled"; las entregadas muestran "Delivered" en verde y las canceladas, "Cancelled" en rojo.
4. **Given** el conductor no empezó el día, **When** toca "Start Day", **Then** se registra el inicio de jornada, el botón muestra que está trabajando mientras espera, y al terminar la tarjeta deja de decir "Ready to start".
5. **Given** el día ya empezó y hay una orden en curso, **When** abre Home, **Then** la tarjeta del día muestra esa orden con su estado y un botón que abre la orden activa.
6. **Given** el día ya empezó y no hay orden en curso, **When** abre Home, **Then** la tarjeta muestra la próxima orden y un botón que abre su detalle.
7. **Given** el conductor no empezó el día y no tiene órdenes hoy, **When** abre Home, **Then** la tarjeta del día dice "No orders today" y ofrece "Start Day" igual, sin pedir confirmación, y en lugar de la lista ve un estado vacío; **When** toca "Start Day", **Then** se registra el inicio de jornada como en el escenario 4.
8. **Given** el día ya empezó y no hay órdenes hoy, **When** abre Home, **Then** la tarjeta del día dice que no hay órdenes asignadas por ahora y no ofrece "Start Day"; la lista muestra el estado vacío.
9. **Given** toca una tarjeta de la lista o su "View →", **When** la orden está asignada y sin aceptar, **Then** abre el detalle de la orden; **When** la orden está en curso, **Then** abre la orden activa.
10. **Given** los datos todavía no llegaron, **When** abre Home, **Then** ve un esqueleto de carga; **Given** no hay red o el servidor falla, **Then** ve un error con "Try again" y la app no se cierra.
11. **Given** Home está abierta, **When** el conductor vuelve a la pestaña o tira la lista hacia abajo, **Then** las órdenes y el estado del día se actualizan.
12. **Given** iniciar el día falla, **When** el servidor responde con error o no hay red, **Then** ve un mensaje que explica que no se pudo empezar el día y puede reintentar; el día no figura como empezado.

---

### User Story 2 - Revisar una orden asignada y aceptarla o rechazarla (Priority: P1)

Desde Home, el conductor abre una orden asignada que todavía no aceptó. El
detalle le da todo para decidir: cuánto falta para que abra la ventana de
pickup, una vista previa de la ruta con la distancia, el pickup y la entrega
con dirección, ventana, contacto e instrucciones, un enlace para navegar al
pickup, la carga (pallets, spaces, peso, altura máxima, descripción), si
necesita tail-lift, la referencia del cliente y lo que va a ganar. Abajo, un
botón grande "Accept & Start" acepta la orden y la pone en camino al pickup;
"Reject order" pide un motivo (de una lista o escrito) y la rechaza. Si la regla de aceptar (fatiga y
compliance, de E4 y E5) lo bloquea, el botón no se puede usar y la pantalla
dice por qué.

**Why this priority**: aceptar es el paso que arranca el trabajo pagado y el
seguimiento. Sin esta pantalla el conductor no puede tomar órdenes.

**Independent Test**: con un back simulado que devuelve una orden asignada, el
detalle muestra sus datos; "Accept & Start" acepta la orden y la pone en
EN_ROUTE_PICKUP (empezando el día si hacía falta); "Reject order" exige un
motivo de la lista, o uno propio de 3 a 500 caracteres, y rechaza; con la regla bloqueada el botón está deshabilitado con los motivos.

**Acceptance Scenarios**:

1. **Given** una orden asignada con pickup a las 9:00 AM y son las 8:42 AM, **When** abre el detalle, **Then** el encabezado dice "Assigned order" y el número, y un aviso dice "Pickup in 18 min" y "Window opens at 9:00 AM".
2. **Given** la ventana de pickup ya abrió o pasó, **When** abre el detalle, **Then** el aviso dice "Pickup window open" o "Pickup window closed at <hora>" en vez de la cuenta regresiva.
3. **Given** la orden tiene coordenadas de pickup y entrega, **When** ve el detalle, **Then** ve una vista previa de la ruta con el pickup y la entrega marcados y la distancia total ("42.8 km") si la orden la trae.
4. **Given** el detalle está abierto, **When** lo recorre, **Then** ve "Pickup · 9:00–10:00 AM" con la dirección, el suburbio y el código postal, y el contacto con su teléfono si existe; "Delivery · 10:30–11:30 AM" igual; las instrucciones de cada parada si existen; "Cargo" con pallets, spaces, peso en kg, altura máxima en m y la descripción; "Tail-lift required" solo si la orden lo pide; el cliente con su referencia externa si existe; y "Your earnings" con el pago al conductor en AUD.
5. **Given** el detalle está abierto, **When** toca "Navigate →" del pickup, **Then** se abre la app de mapas del teléfono con la dirección de pickup como destino.
6. **Given** el contacto de una parada tiene teléfono, **When** lo toca, **Then** se abre el marcador del teléfono con ese número.
7. **Given** la regla de aceptar dice "allowed" y el día ya empezó, **When** toca "Accept & Start", **Then** la orden se acepta, pasa a "En route to pickup", el tracking empieza y la app abre la orden activa.
8. **Given** el conductor no tocó "Start Day", **When** toca "Accept & Start", **Then** el botón avisa en una línea que también empieza el día ("Starts your day"), la app registra el inicio de jornada, después acepta la orden y sigue como en el escenario 7.
9. **Given** el inicio de jornada sale bien y la aceptación falla, **When** el conductor reintenta, **Then** el día sigue empezado y el reintento solo acepta la orden.
10. **Given** el conductor tiene otra orden en curso, **When** abre el detalle de una orden asignada, **Then** "Accept & Start" está deshabilitado con "Finish your current order first"; "Reject order" sigue disponible.
11. **Given** la regla de aceptar dice "blocked", **When** ve el detalle, **Then** "Accept & Start" está deshabilitado y debajo aparecen los motivos con el texto de `describeBlockReason` ("Daily limit reached", "Public Liability expired"...).
12. **Given** la regla de aceptar todavía no se puede evaluar (sus datos no cargaron), **When** ve el detalle, **Then** "Accept & Start" está deshabilitado con un aviso de que se está comprobando si puede aceptar, y un error con reintento si la carga falla.
13. **Given** el conductor toca "Reject order", **When** se abre el pedido de motivo, **Then** ve los motivos "Not enough hours left", "Vehicle issue", "Can't make the pickup window", "Personal reason" y "Other", y no puede confirmar sin elegir uno.
14. **Given** el conductor elige "Other", **When** se abre el campo de texto, **Then** no puede confirmar hasta escribir entre 3 y 500 caracteres.
15. **Given** el conductor confirmó un motivo, **When** el rechazo se registra, **Then** el back recibe el texto del motivo, la orden desaparece de su lista y la app vuelve a Home.
16. **Given** aceptar o rechazar falla, **When** el servidor responde con error o no hay red, **Then** el conductor ve un mensaje claro, la orden queda como estaba y puede reintentar. Sin red, "Accept & Start" tampoco empieza el día.
17. **Given** es la primera orden que acepta y la app no tiene permiso de ubicación, **When** toca "Accept & Start", **Then** antes del aviso del sistema ve una pantalla que explica por qué la app necesita su ubicación durante el viaje.
18. **Given** el conductor abre el detalle de una orden ya aceptada o en curso, **When** carga, **Then** la app lo lleva a la orden activa; **Given** la orden fue cancelada o reasignada, **Then** ve que ya no está disponible y vuelve a Home.

---

### User Story 3 - Avanzar la orden activa paso a paso (Priority: P1)

Durante el viaje, el conductor mira la orden activa. Arriba, una tarjeta azul
dice en qué estado está y hacia dónde va. Debajo, un botón verde grande dice
cuál es el siguiente paso ("Arrived at Pickup", "Start Loading", "Depart to
Delivery", "Arrived at Delivery"); al tocarlo, la orden avanza un paso. Hay un
botón para navegar a la parada que toca, los datos de esa parada (dirección,
contacto, ventana, nota), un botón para llamar al contacto, el progreso del día
con los pasos hechos y su hora, y el estado de fatiga. Al llegar a la entrega,
el botón final "Complete delivery" lleva al POD (E3).

**Why this priority**: es la pantalla que el conductor usa durante todo el
viaje y la que deja registro del avance real de la orden. `CLAUDE_MOBILE.md` la
llama la pantalla más crítica.

**Independent Test**: con un back simulado y una orden en EN_ROUTE_PICKUP, la
pantalla muestra el estado y el siguiente paso; cada toque del botón manda el
siguiente estado y la pantalla avanza hasta AT_DELIVERY, donde aparece
"Complete delivery".

**Acceptance Scenarios**:

1. **Given** la orden está en EN_ROUTE_PICKUP, **When** abre la orden activa, **Then** el encabezado dice "Active order" y el número, la tarjeta de estado dice "En route to pickup" y el destino (el pickup), y el botón de siguiente paso dice "Arrived at Pickup".
2. **Given** el conductor toca el botón de siguiente paso, **When** el cambio se registra, **Then** la orden avanza exactamente un paso en este orden: EN_ROUTE_PICKUP → AT_PICKUP ("Start Loading") → LOADING ("Depart to Delivery") → IN_TRANSIT ("Arrived at Delivery") → AT_DELIVERY.
3. **Given** el conductor toca el botón, **When** el cambio todavía no terminó, **Then** el botón muestra que está trabajando y un segundo toque no manda otro cambio.
4. **Given** la orden está en EN_ROUTE_PICKUP, AT_PICKUP o LOADING, **When** ve la pantalla, **Then** la sección de parada muestra el pickup ("Pick up at") y el botón "Navigate to pickup"; desde IN_TRANSIT muestra la entrega ("Drop off at") y "Navigate to delivery".
5. **Given** la sección de parada está visible, **When** la ve, **Then** muestra el nombre o dirección, el suburbio y el código postal, el contacto, la ventana en Melbourne y, si existen, las instrucciones y "Tail-lift required" como nota destacada.
6. **Given** la parada tiene teléfono de contacto, **When** toca "Call site contact", **Then** se abre el marcador con ese número; sin teléfono, el botón no aparece.
7. **Given** el back devuelve ETA para la orden, **When** está en camino a una parada, **Then** la tarjeta de estado muestra los minutos que faltan, los km restantes y la hora estimada de llegada en Melbourne; sin ETA, la tarjeta muestra solo el estado y el destino.
8. **Given** la orden tiene historial de eventos, **When** ve "Today's progress", **Then** ve los pasos hechos con su hora en Melbourne (aceptada, pickup, en tránsito...), el paso actual destacado y los que faltan hasta "Complete delivery".
9. **Given** la pantalla está abierta, **When** ve la sección de fatiga, **Then** ve las horas trabajadas de las 12, el tiempo desde el último break y cuánto falta para el próximo, con los colores del semáforo de E4.
10. **Given** la orden está en AT_DELIVERY, **When** ve la pantalla, **Then** el botón de siguiente paso dice "Complete delivery" y lleva al flujo de POD.
11. **Given** el servidor rechaza un cambio de estado (la orden fue cancelada o ya estaba en otro estado), **When** responde, **Then** el conductor ve qué pasó, la pantalla se actualiza con el estado real y, si la orden se canceló, vuelve a Home.
12. **Given** la orden está en curso, **When** el conductor sale de la pantalla, **Then** Home muestra el acceso directo a la orden activa (US1, escenario 5).
13. **Given** los datos no llegaron o fallaron, **When** abre la orden activa, **Then** ve un esqueleto de carga o un error con "Try again", y la app no se cierra.

---

### User Story 4 - Seguir avanzando la orden sin señal (Priority: P2)

El conductor entra a un dock o un sótano sin señal y toca "Arrived at Pickup".
La app no espera a la red: registra el paso en el teléfono, la pantalla avanza
al siguiente paso y muestra que hay cambios "Pending sync". Cuando vuelve la
señal, la app manda los cambios pendientes en el orden en que se hicieron y el
aviso desaparece. Si cierra la app o se le apaga el teléfono antes, los cambios
siguen guardados y se mandan al volver.

**Why this priority**: es la regla crítica 3 de `CLAUDE_MOBILE.md` ("nunca
perder un cambio"). Va después de las P1 porque el flujo con red ya entrega
valor y la cola se monta sobre él.

**Independent Test**: con la red cortada en el test, tocar el siguiente paso
deja el cambio en una cola visible; al restablecer la red, la cola manda los
cambios en orden al back simulado y queda vacía.

**Acceptance Scenarios**:

1. **Given** no hay red, **When** el conductor toca el botón de siguiente paso, **Then** la pantalla avanza al siguiente paso de inmediato y muestra "Pending sync" con la cantidad de cambios pendientes.
2. **Given** hay cambios pendientes, **When** vuelve la red, **Then** la app los manda uno por uno en el orden en que se hicieron, sin intervención del conductor, y el aviso desaparece cuando la cola queda vacía.
3. **Given** hay cambios pendientes, **When** el conductor cierra la app o reinicia el teléfono y la vuelve a abrir, **Then** los cambios siguen pendientes y se mandan cuando hay red.
4. **Given** un envío falla por un error temporal (sin red, el servidor no responde, límite de pedidos), **When** falla, **Then** el cambio queda en la cola y se reintenta más tarde, sin perderse.
5. **Given** el servidor rechaza un cambio de la cola de forma definitiva (la orden fue cancelada o el paso no corresponde), **When** responde, **Then** ese cambio y los siguientes de la misma orden salen de la cola, el conductor ve un aviso que explica qué pasó y la pantalla muestra el estado real de la orden.
6. **Given** hay cambios pendientes, **When** el conductor abre Home, **Then** la orden muestra el estado local (el último paso que hizo) y la marca "Pending sync".
7. **Given** la orden tiene cambios pendientes, **When** llega a AT_DELIVERY sin red, **Then** puede ir al POD igual; el POD sin red lo resuelve E3.
8. **Given** el conductor cierra sesión con cambios pendientes, **When** confirma el logout, **Then** la app le avisa antes que hay cambios sin sincronizar y cuántos.
9. **Given** el conductor tocó "Arrived at Pickup" a las 9:15 AM sin red, **When** ve "Today's progress" mientras el cambio está pendiente, **Then** el paso muestra 9:15 AM (la hora del toque en el teléfono, en Melbourne) con la marca "Pending sync"; **When** el cambio se sincroniza, **Then** el paso muestra la hora que registró el back, que es la de llegada del pedido y no la del toque.

---

### User Story 5 - Compartir la ubicación mientras la orden está en curso (Priority: P2)

Al aceptar una orden, la app empieza a mandar la ubicación del conductor
aunque la app esté en segundo plano o la pantalla apagada. En Android, una
notificación fija dice que TruckConnect está siguiendo la orden y cuál. Cuando
el sistema entrega varias posiciones juntas, o el teléfono las junta sin
señal, la app manda solo la más reciente: la oficina ve dónde está el camión
ahora, no un recorrido con horas falsas. El seguimiento ahorra batería:
precisión equilibrada en movimiento y menos posiciones cuando el camión lleva
más de 5 minutos detenido. Al entregar o si la orden se cancela, el
seguimiento para. En el perfil, una fila "Background location" en
Preferences muestra si el permiso de ubicación en segundo plano está dado y
abre los ajustes del teléfono.

**Why this priority**: la oficina necesita ver dónde va cada orden y el
cliente recibe el seguimiento público. Va después de las P1 porque el avance de
estado no depende de él, y exige una verificación en dispositivo que hace una
persona.

**Independent Test**: con el módulo de ubicación simulado en los tests,
aceptar una orden arranca el seguimiento; de un lote de posiciones, solo la
más reciente llega al back simulado; sin red se guarda la última posición y se
manda al volver; entregar o cancelar la orden detiene el seguimiento. Lo nativo (segundo
plano real, notificación fija) se prueba con un flujo en `.maestro/` que corre
una persona.

**Acceptance Scenarios**:

1. **Given** el conductor aceptó una orden y dio permiso de ubicación en segundo plano, **When** la orden queda en curso, **Then** el seguimiento empieza y en Android aparece la notificación fija "TruckConnect tracking" con el número de la orden.
2. **Given** el seguimiento está activo, **When** el sistema entrega varias posiciones juntas, **Then** la app manda solo la de hora de captura más reciente y descarta las demás, sin suponer un intervalo fijo entre entregas.
3. **Given** el seguimiento está activo y no hay red, **When** llegan posiciones, **Then** la app guarda en el teléfono solo la más reciente (cada nueva reemplaza a la anterior) y la manda cuando vuelve la red.
4. **Given** una posición guardada sin red, **When** la orden se entrega o se cancela antes de que vuelva la red, **Then** la posición se descarta y no se manda.
5. **Given** el camión lleva más de 5 minutos detenido, **When** sigue detenido, **Then** la app pide posiciones con menos frecuencia; **When** vuelve a moverse, **Then** recupera la frecuencia normal.
6. **Given** la orden pasa a DELIVERED o CANCELLED, **When** la app se entera, **Then** el seguimiento para y la notificación fija desaparece.
7. **Given** el conductor cierra sesión, **When** confirma, **Then** el seguimiento para y la posición guardada, si hay, se descarta.
8. **Given** el conductor negó el permiso de ubicación, **When** acepta una orden, **Then** la orden se acepta igual, la orden activa muestra un aviso de que la ubicación no se comparte y un botón para abrir los ajustes del teléfono.
9. **Given** la app se reabre con una orden en curso y el seguimiento no está corriendo, **When** abre, **Then** el seguimiento se reanuda solo, si el permiso sigue dado.
10. **Given** la orden activa está abierta con el seguimiento corriendo, **When** la ve, **Then** una franja arriba dice "TruckConnect tracking" y el número de la orden, como en el mockup.
11. **Given** el conductor abre su perfil, **When** ve Preferences, **Then** ve la fila "Background location" con "On" si el permiso de ubicación en segundo plano está dado y "Off" si no.
12. **Given** la fila "Background location" está visible, **When** el conductor la toca, **Then** se abren los ajustes de la app en el teléfono; al volver, la fila muestra el estado nuevo del permiso.

---

### Edge Cases

- **Dos órdenes en curso a la vez.** La app no deja aceptar una segunda (US2, escenario 10), pero la oficina puede devolver más de una orden en un estado de viaje. La orden activa es la más antigua por inicio de la ventana de pickup; las otras aparecen en la lista con su estado. Mientras haya una orden en curso, "Accept & Start" de otra orden está deshabilitado con "Finish your current order first".
- **Aceptar sin haber empezado el día.** "Accept & Start" empieza el día y después acepta (US2, escenarios 8 y 9). Sin red no hace ninguna de las dos cosas. Si el conductor está en break, el botón no termina el break: la regla de aceptar decide si puede.
- **Órdenes de otros días.** Home lista solo las órdenes con pickup hoy en Melbourne, más cualquier orden en curso aunque su pickup haya sido ayer (un viaje que cruzó la medianoche).
- **Orden cancelada por la oficina mientras el conductor la mira.** Al actualizar, el detalle o la orden activa muestra que fue cancelada, con el motivo si viene, y vuelve a Home. Si había cambios pendientes de esa orden en la cola, salen de la cola (US4, escenario 5).
- **Orden reasignada a otro conductor.** El back responde que no existe o que no tiene permiso: la app lo trata igual que una cancelación ("This order is no longer assigned to you").
- **Paso repetido.** Si el envío de un cambio de la cola llega dos veces (por ejemplo, la respuesta se perdió), el back responde que el paso no corresponde; si el estado real de la orden ya es ese paso o uno posterior, la app lo da por bueno y no muestra error.
- **Fecha y hora.** Todas las horas se muestran en `Australia/Melbourne`, incluido el cambio de horario de verano.
- **Datos opcionales vacíos.** Sin contacto, sin instrucciones, sin ventana de entrega, sin distancia o sin referencia externa: la fila no aparece; nunca "null" ni guiones sueltos.
- **Sesión vencida con cambios en cola.** La cola espera a que la sesión se renueve; si el refresco falla y el conductor tiene que volver a entrar, los cambios siguen guardados y se mandan con la nueva sesión del mismo conductor. Si entra otro conductor en el mismo teléfono, los cambios del anterior no se mandan con la sesión nueva.
- **Batería baja.** Cada posición lleva el nivel de batería si el teléfono lo da; el seguimiento no se apaga solo por batería baja.

## Requirements _(mandatory)_

### Functional Requirements

**Home / Today**

- **FR-001**: Home MUST mostrar la fecha de hoy en Melbourne, la tarjeta "Your day" y la lista "Today's orders" con las órdenes propias cuyo pickup es hoy, más las que estén en curso.
- **FR-002**: La tarjeta del día MUST tener tres formas: "Ready to start" (día sin empezar, con cantidad de órdenes, primer pickup y "Start Day"; sin órdenes dice "No orders today" y ofrece "Start Day" igual), "orden en curso" (con acceso a la orden activa) y "próxima orden" (día empezado sin orden en curso, con acceso a su detalle).
- **FR-003**: "Start Day" MUST registrar el inicio de jornada con el mismo evento que usa la pestaña Fatigue (E4) y refrescar el estado de fatiga en toda la app.
- **FR-004**: Cada tarjeta de la lista MUST mostrar número de orden, hora de pickup, suburbio y dirección de pickup y de entrega, pallets y peso, y una etiqueta de estado con el color del semáforo (azul en curso, verde entregada, rojo cancelada, "Next up" para la próxima pendiente, "Scheduled" para el resto).
- **FR-005**: Home MUST mantener `HomeHeader` y `ComplianceBanner` de E5 en su lugar actual.
- **FR-006**: Home MUST tener estados de carga, vacío y error con reintento, y actualizarse al volver a la pestaña y al tirar hacia abajo.

**Detalle de orden**

- **FR-007**: El detalle MUST mostrar todos los datos de la orden que el contrato trae para el conductor: número, ventana de pickup y de entrega, direcciones, contactos, instrucciones, carga, tail-lift, referencia externa, distancia estimada y pago al conductor formateado en AUD desde centavos.
- **FR-008**: El detalle MUST mostrar una cuenta regresiva a la apertura de la ventana de pickup, o el estado de la ventana si ya abrió o cerró.
- **FR-009**: El detalle MUST mostrar una vista previa de la ruta con el pickup y la entrega marcados a partir de sus coordenadas.
- **FR-010**: "Navigate" MUST abrir la app de mapas del teléfono con la parada como destino; un teléfono de contacto MUST abrir el marcador.
- **FR-011**: "Accept & Start" MUST consultar la regla de aceptar de E4 y E5 (`evaluateOrderAcceptance`) y estar deshabilitado con los motivos (`describeBlockReason`) cuando está "blocked" o "unknown".
- **FR-012**: "Accept & Start" MUST, en este orden: registrar el inicio de jornada si el día no empezó, aceptar la orden, pasarla a EN_ROUTE_PICKUP y abrir la orden activa. Si un paso falla, los anteriores quedan hechos y el reintento sigue desde el que falló.
- **FR-012a**: "Accept & Start" MUST estar deshabilitado con "Finish your current order first" mientras el conductor tenga otra orden en curso.
- **FR-013**: "Reject order" MUST pedir un motivo de la lista ("Not enough hours left", "Vehicle issue", "Can't make the pickup window", "Personal reason") o, con "Other", uno escrito de 3 a 500 caracteres; MUST mandar el texto del motivo al back y volver a Home al terminar.
- **FR-014**: Aceptar y rechazar MUST requerir conexión: sin red, la app lo dice y no encola la acción, porque el back valida la asignación y la regla de aceptar en el momento. Sin red, "Accept & Start" tampoco registra el inicio de jornada.

**Orden activa**

- **FR-015**: La orden activa MUST mostrar el estado actual, el destino, el botón de siguiente paso con el texto del paso, navegación y datos de la parada que toca, llamada al contacto, "Today's progress" y el estado de fatiga.
- **FR-016**: El botón de siguiente paso MUST avanzar la orden exactamente un paso del ciclo EN_ROUTE_PICKUP → AT_PICKUP → LOADING → IN_TRANSIT → AT_DELIVERY, y nunca mandar dos cambios por toques repetidos.
- **FR-017**: En AT_DELIVERY, el botón MUST decir "Complete delivery" y llevar al flujo de POD. Hasta que E3 exista, ese destino es una pantalla mínima que dice que el POD llega en una próxima versión.
- **FR-018**: La orden activa MUST mostrar ETA, km restantes y hora estimada de llegada cuando el back los da, y omitirlos cuando no.
- **FR-019**: Cada cambio de estado MUST mandar la última posición conocida del conductor junto con el estado, si la app tiene una.

**Cola offline**

- **FR-020**: Los cambios de estado MUST pasar por una cola guardada en el teléfono que sobrevive al cierre de la app y al reinicio.
- **FR-021**: La cola MUST mandar los cambios en el orden en que se hicieron, de a uno, y reintentar con espera creciente los errores temporales (sin red, sin respuesta, 429, 5xx).
- **FR-022**: Un rechazo definitivo del back (4xx que no sea 401 ni 429) MUST sacar de la cola ese cambio y los siguientes de la misma orden y avisar al conductor; si el estado real ya es el pedido o uno posterior, MUST darse por bueno sin aviso.
- **FR-023**: La app MUST mostrar el estado local de la orden (con los cambios pendientes aplicados) y la marca "Pending sync" con la cantidad de cambios pendientes mientras la cola no esté vacía.
- **FR-023a**: Mientras un cambio de estado está pendiente, "Today's progress" MUST mostrar para ese paso la hora local del toque, marcada como pendiente. Al sincronizarse, MUST mostrar la hora del evento que devuelve el back.
- **FR-024**: La cola MUST estar ligada al conductor que hizo los cambios: no se manda con la sesión de otro conductor, y el logout avisa si hay cambios pendientes.
- **FR-025**: La cola MUST quedar lista para que E3 y E6 encolen sus propias acciones (POD, incidentes) sin una segunda cola.

**Seguimiento GPS**

- **FR-026**: El seguimiento MUST empezar al aceptar una orden, seguir con la app en segundo plano o la pantalla apagada, y parar cuando la orden pasa a DELIVERED o CANCELLED, o al cerrar sesión.
- **FR-027**: En Android, mientras el seguimiento corre, MUST verse una notificación fija con el número de la orden.
- **FR-028**: La app MUST tolerar posiciones entregadas en lote o a intervalos irregulares y mandar al back solo la de hora de captura más reciente de cada entrega. Sin red, MUST guardar en el teléfono solo la última posición y mandarla al volver la red; al terminar la orden o cerrar sesión, la descarta.
- **FR-029**: El seguimiento MUST usar precisión equilibrada en movimiento y bajar la frecuencia cuando el camión lleva más de 5 minutos detenido.
- **FR-030**: La app MUST pedir el permiso de ubicación en contexto, la primera vez que el conductor acepta una orden, con una explicación previa; si lo niega, la orden se acepta igual y la orden activa avisa que la ubicación no se comparte.
- **FR-031**: Si la app se abre con una orden en curso y el seguimiento parado, MUST reanudarlo cuando el permiso lo permite.
- **FR-032**: Preferences del perfil MUST mostrar la fila "Background location" con el estado del permiso de ubicación en segundo plano ("On" u "Off"), y al tocarla abrir los ajustes de la app en el teléfono. No guarda ninguna preferencia propia.

**Nativo y web**

- **FR-033**: Cada pantalla que usa un módulo nativo (ubicación, apertura de mapas o marcador) MUST tener una versión web que se pueda renderizar para Playwright y el ui-reviewer.
- **FR-034**: Lo nativo de esta épica (permiso de ubicación, seguimiento en segundo plano, notificación fija, cola sin red) MUST tener su flujo en `.maestro/`, y el PR de cada historia que lo toque MUST pedir que una persona corra `pnpm e2e:android`.

### Key Entities _(include if feature involves data)_

- **Orden**: una orden asignada al conductor. Número, estado del ciclo, ventana de pickup y de entrega, paradas (dirección, suburbio, código postal, coordenadas, contacto, instrucciones), carga (pallets, spaces, peso, altura, descripción, tail-lift), referencia externa, distancia estimada, pago al conductor en centavos y su historial de eventos.
- **Paso del ciclo**: un estado de viaje (EN_ROUTE_PICKUP, AT_PICKUP, LOADING, IN_TRANSIT, AT_DELIVERY) con el texto de su botón y la parada que le corresponde (pickup o entrega).
- **Cambio pendiente**: una acción encolada en el teléfono. Conductor, orden, estado pedido, posición opcional, hora en que se hizo y cantidad de intentos.
- **Posición**: un punto capturado por el teléfono. Latitud, longitud, precisión, velocidad, rumbo, nivel de batería y hora de captura. La hora de captura solo sirve para elegir la más reciente: el back no la recibe.
- **Día del conductor**: el estado de jornada de E4 (sin empezar, trabajando, en break, terminado), que decide la forma de la tarjeta "Your day".

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Desde Home, el conductor llega a la orden activa en un toque, y empieza el día en un toque.
- **SC-002**: Avanzar un paso de la orden es un solo toque sobre un botón de al menos 60 px de alto, con o sin red.
- **SC-003**: Ningún cambio de estado hecho sin red se pierde: tras cortar la red, hacer cambios, cerrar la app y recuperar la red, el 100 % llega al back en el orden en que se hicieron.
- **SC-004**: Mientras la orden está en curso, la última posición capturada siempre llega al back: con red, al recibirla; sin red, en cuanto la red vuelve.
- **SC-005**: El seguimiento no queda corriendo después de entregar, cancelar o cerrar sesión, en el 100 % de los casos probados.
- **SC-006**: Todo el texto de estas pantallas es de al menos 16 pt, todo control táctil mide al menos 60 px y el contraste pasa la revisión de accesibilidad automática.
- **SC-007**: Ningún error de red cierra la app: cada pantalla de la épica muestra un estado de error con reintento.

## Assumptions

- **El contrato manda.** Las pantallas usan solo lo que `docs/openapi.json` trae. El contrato no da el nombre del cliente al conductor (`GET /clients/{id}` es solo admin): el detalle muestra la referencia externa de la orden y omite el nombre. Tampoco da la duración estimada antes de aceptar: el detalle muestra la distancia y omite "Est. duration".
- **La vista previa de la ruta es esquemática.** El mockup dibuja una línea entre dos puntos sobre una grilla. Se reproduce así, sin mapa real ni servicio de mapas: un mapa real es una dependencia y un costo que esta épica no necesita.
- **ETA desde el back.** La orden activa usa el ETA en vivo del back para la orden; si el back no lo da (todavía no hay posiciones, o devuelve vacío), la tarjeta no muestra minutos.
- **"Accept & Start" son dos pasos del back**: aceptar y pasar a EN_ROUTE_PICKUP, como dice la nota del mockup `11`. Si el segundo falla, la orden queda aceptada y la orden activa ofrece "Start trip to pickup" como siguiente paso.
- **El ciclo del conductor termina en AT_DELIVERY.** DELIVERED lo pone el envío del POD (E3); CANCELLED y DISPUTED los pone la oficina.
- **"View all" del mockup `10` queda fuera.** No hay pantalla de historial de órdenes en el alcance de E2; la lista de Home ya muestra todas las de hoy.
- **El menú "⋮" del detalle y el botón de carrito de la orden activa quedan fuera**: el mockup no dice qué hacen y no hay endpoint que los respalde.
- **La sección de fatiga de la orden activa reutiliza los datos y el semáforo de E4**; no agrega cálculos nuevos.
- **Un cambio encolado queda con la hora de llegada, no con la del toque.** `POST /orders/{id}/status` no acepta la hora del evento: el back registra el paso cuando recibe el pedido. Un cambio hecho sin red a las 9:15 AM y sincronizado a las 9:40 AM queda en el historial de la orden (y en lo que ven la oficina y el cliente) a las 9:40 AM. La app muestra la hora del toque solo mientras el cambio está pendiente (US4, escenario 9). Es el hueco 6 de `docs/plan-maestro.md`: corregirlo exige que el back acepte la hora del evento.
- **Las acciones de fatiga no se encolan** (hueco 5 del plan maestro): "Start Day" sin red muestra el error y no queda pendiente.
- **Se reutiliza lo que dejó E5**: la regla de aceptar, `HomeHeader`, `ComplianceBanner` y el diálogo de confirmación.
- **Historial de recorrido incompleto, a propósito.** Con el contrato actual, el back guarda solo las posiciones que llegan en vivo. Un recorrido completo con horas reales exige que el back acepte lotes con hora de captura; esa spec es otra.
- **Verificación en dispositivo.** El GPS manejando de verdad, el modo avión de punta a punta y el consumo de batería son la verificación en dispositivo del plan maestro, después de E3; no son criterio de aceptación de esta spec.
