# Feature Specification: Rediseño visual

**Feature Branch**: `spec-197`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "Rediseño visual de la app. Tengo un diseño nuevo aprobado por el dueño para Home, Fatigue, Compliance y Profile, en ../truckconnect-mobile-ref/rediseno-2026-12-09/ (HTML y PNG de cada pantalla, y LEEME.md con la guía de estilo y las decisiones). El acento pasa de azul a verde en toda la app. Las pantallas que no están en el diseño (login, detalle de orden, POD, incidentes, notificaciones) mantienen su layout con los colores nuevos. Los mockups nuevos reemplazan a los de esas cuatro pantallas en docs/mockups y hay que actualizar design-system.md y los tokens. Si el diseño muestra datos que la API no da, dime cuáles antes de seguir."

## Clarifications

### Session 2026-12-09

Decisiones tomadas antes de escribir la spec, al cruzar el diseño con `docs/openapi.json`:

- Q: ¿Qué hace Home con el tiempo de manejo estimado ("5h 20m") y los minutos por orden ("25 min"), que la API no da? → A: Se quitan del diseño. Home muestra solo distancias.
- Q: ¿Qué muestra el total de km si a una orden le falta la distancia estimada? → A: Un guion largo (`—`) en lugar del número.
- Q: ¿El email del perfil se puede editar? → A: No, la API no lo permite. La fila es de solo lectura y no lleva chevron.
- Q: ¿Qué hace el botón rojo de la cabecera de Home? → A: Abre el reporte de incidente que ya existe.
- Q: ¿Qué muestra el chip "HVNL compliant" de Fatigue, si ningún campo dice que el conductor cumple? → A: El estado del semáforo de fatiga que la app ya calcula, con un texto que no promete cumplimiento legal.
- Q: ¿De qué período es el número "Deliveries" del perfil? → A: Del mes en curso. La etiqueta pasa a decir "This month".
- Q: ¿Las barras de "This week" en Fatigue usan el resumen semanal que ya da la API (`/fatigue/week-summary`) o se calculan en la app desde los eventos de fatiga? → A: El resumen semanal (`byDay`), como hoy. La decisión anterior de calcularlas desde los eventos partía de una premisa falsa (que ningún endpoint daba horas por día) y queda reemplazada.
- Q: En Home, ¿qué pasa cuando el conductor toca "See all" o la tarjeta "N more orders"? → A: Los dos despliegan en Home las demás órdenes, cada una con su tarjeta completa. Con la lista abierta, la tarjeta resumen desaparece. No se crea una pantalla de órdenes.
- Q: En Profile, ¿se construye la edición del perfil (nombre, teléfono y contacto de emergencia) o esos controles no se muestran? → A: No se construye. Se quitan "Edit profile", el chevron del teléfono y el botón "Add". La fila del contacto dice "Not set" en solo lectura. La edición puede ser una épica aparte, con su mockup.
- Q: En Profile, ¿dónde quedan Preferences, "My incidents" y la versión de la app, si el diseño solo muestra un botón y una fila "Settings"? → A: Siguen en Profile con el estilo nuevo. Se quitan el botón de la cabecera y la fila "Settings". El rediseño no agrega pantallas.

## User Scenarios & Testing _(mandatory)_

El dueño aprobó un diseño nuevo para las cuatro pantallas de las pestañas:
Home, Fatigue, Compliance (la pestaña Docs) y Profile. Cambia el acento de la
marca: de azul a verde oscuro, en toda la app. Cambia también la forma, con
tarjetas más redondeadas, botones en píldora y una barra inferior flotante.

El rediseño no agrega funciones ni pide datos nuevos a la API. Todo lo que
muestran las pantallas nuevas ya lo muestra hoy la app, o sale de un endpoint
que la app ya consume. Lo que el diseño muestra y la API no da quedó decidido
en las aclaraciones de arriba.

La fuente del diseño es `../truckconnect-mobile-ref/rediseno-2026-12-09/`
(fuera del repo). La spec la trae al repo: sus HTML y PNG reemplazan a
`docs/mockups/10_driver_home`, `12_driver_fatigue`, `13_driver_compliance` y
`14_driver_profile`, y desde entonces la fuente es `docs/mockups/`.

Los mockups nuevos muestran datos de ejemplo (Alex, 86 km, 14 km) y, en Home,
el tiempo de manejo que se decidió quitar. La pantalla construida no lleva
esos tiempos aunque el mockup los muestre. La diferencia queda anotada junto
al mockup para que la revisión visual no la marque como defecto.

### User Story 1 - La app entera con la identidad nueva (Priority: P1)

El conductor abre la app y todo lo que ve usa la paleta nueva: el verde como
acento, el fondo verdoso claro, el texto casi negro con un tono verde. Lo ve
también en las pantallas que no se rediseñan: Sign in, el detalle de orden, la
orden en curso, los tres pasos del POD, el rechazo de una orden,
Notifications y las pantallas de incidentes. Esas pantallas conservan su
disposición; solo cambian sus colores. La barra inferior pasa a ser una
píldora flotante, y la pestaña activa se marca con un fondo tintado.

**Why this priority**: Es la base de todas las demás. Sin la paleta nueva en
los tokens, cada pantalla rediseñada tendría que traer sus propios colores, y
la app quedaría con dos identidades a la vez.

**Independent Test**: Recorrer cada pantalla que no se rediseña y comprobar
que ningún elemento usa el azul anterior, que el acento es el verde nuevo y
que la disposición es la misma de antes.

**Acceptance Scenarios**:

1. **Given** cualquier pantalla de la app, **When** se dibuja, **Then** sus
   acciones principales, enlaces, foco y pestaña activa usan el acento verde, y
   ningún elemento usa el azul de acento anterior.
2. **Given** la pantalla Sign in, **When** se dibuja, **Then** conserva su
   disposición actual y su fondo de marca usa los verdes nuevos en lugar del
   degradado celeste.
3. **Given** el detalle de orden, la orden en curso, el POD, Notifications o
   una pantalla de incidentes, **When** se dibuja, **Then** conserva su
   disposición actual con los colores nuevos.
4. **Given** una orden en curso, **When** aparece su estado, **Then** se
   marca con el color de "en progreso" de la paleta nueva (el azul de
   información del diseño), acompañado de su etiqueta.
5. **Given** la barra inferior, **When** una pestaña está activa, **Then** se
   ve como píldora flotante, con la pestaña activa sobre fondo tintado, y cada
   pestaña conserva su punto de aviso cuando corresponde.
6. **Given** `design-system.md`, **When** se lee después del cambio, **Then**
   describe la paleta, los radios y las reglas nuevas, y cada valor coincide
   con los tokens de la app.

---

### User Story 2 - Home rediseñado (Priority: P2)

El conductor abre Home y ve, arriba, la fecha y el saludo con su nombre, y a
la derecha el botón rojo de incidente y la campana de notificaciones. Si un
documento vence pronto, debajo aparece una franja ámbar con el aviso y el
botón "Renew". La tarjeta principal, verde, resume el día: el estado, cuántas
órdenes hay, la primera recogida, la distancia total y el botón "Start Day".
Abajo, "Today's orders" muestra la orden siguiente con su recorrido de
recogida a entrega y su distancia, y una tarjeta que resume las demás.

**Why this priority**: Es la pantalla que el conductor abre cada mañana. Es
la que más cambia en estructura.

**Independent Test**: Con un día de tres órdenes de prueba, abrir Home y
comprobar cada bloque contra el mockup 10, sin tiempos de manejo.

**Acceptance Scenarios**:

1. **Given** un día con tres órdenes y la distancia estimada en todas, **When**
   el conductor abre Home, **Then** la tarjeta principal muestra "3 orders
   today", la hora y el suburbio de la primera recogida, y la suma de las
   distancias en km. No muestra tiempo de manejo.
2. **Given** un día en que a alguna orden le falta la distancia estimada,
   **When** el conductor abre Home, **Then** la distancia total muestra `—`.
3. **Given** la orden siguiente del día, **When** se dibuja su tarjeta,
   **Then** muestra "Next up", su número, su hora, el suburbio y la dirección
   de recogida y de entrega, y su distancia. No muestra minutos.
4. **Given** una orden sin distancia estimada, **When** se dibuja su tarjeta,
   **Then** la distancia no aparece y el resto de la tarjeta se ve igual.
5. **Given** más de una orden en el día, **When** se dibuja Home, **Then** las
   demás aparecen resumidas en una tarjeta ("2 more orders" con sus números).
   **When** el conductor toca esa tarjeta o "See all", **Then** las demás
   órdenes se despliegan en Home, cada una con su tarjeta completa, y la
   tarjeta resumen desaparece.
6. **Given** la cabecera de Home, **When** el conductor toca el botón rojo,
   **Then** se abre el reporte de incidente que ya existe.
7. **Given** la cabecera de Home, **When** el conductor toca la campana,
   **Then** se abre Notifications, y la campana lleva el punto cuando hay
   avisos sin leer.
8. **Given** un documento que vence en 32 días, **When** el conductor abre
   Home, **Then** ve la franja ámbar "Public Liability expires in 32 days" con
   el botón "Renew", que lleva a renovar ese documento.
9. **Given** una orden ya en curso, o el día terminado, o un día sin órdenes,
   **When** el conductor abre Home, **Then** ve los mismos casos que hoy
   (acceso a la orden en curso, día vacío), con el estilo nuevo.

---

### User Story 3 - Fatigue rediseñado (Priority: P3)

El conductor abre Fatigue y ve el anillo de horas del turno con el estado en
el centro, tres datos debajo (horas que le quedan, próximo break y horas de la
semana), el botón de la acción que toca ("Start Day", el break o el fin del
día), los eventos de hoy y las barras de la semana. El chip junto a "Standard
Hours" muestra su nivel de fatiga en el semáforo, con un texto que describe
sus horas sin prometer que cumple la ley.

**Why this priority**: Es la pantalla de seguridad del conductor. Su lógica
ya existe; aquí cambia la forma y el chip.

**Independent Test**: Con estados de fatiga de prueba (fuera de turno, menos
de 9 h, entre 9 y 11 h, más de 11 h), abrir Fatigue y comprobar el chip, el
anillo y las barras contra el mockup 12.

**Acceptance Scenarios**:

1. **Given** un conductor con menos de 9 h trabajadas, **When** abre Fatigue,
   **Then** el chip es verde y dice un texto de nivel bajo de fatiga, sin la
   palabra "compliant" ni otra promesa de cumplimiento legal.
2. **Given** un conductor con entre 9 y 11 h, **When** abre Fatigue, **Then**
   el chip es ámbar con su texto; **Given** más de 11 h, **Then** el chip es
   rojo con su texto. Los tres textos son distintos y el color nunca va solo.
3. **Given** un conductor fuera de turno, **When** abre Fatigue, **Then** el
   anillo muestra "OFF DUTY", "0h 00m" y "of 12h shift limit", y los datos
   muestran 12h 00m restantes y "None" como próximo break.
4. **Given** horas trabajadas en varios días de la semana, **When** el
   conductor abre Fatigue, **Then** cada barra muestra las horas de su día,
   el día de hoy va resaltado y el total dice "Xh / 72h".
5. **Given** un día sin eventos, **When** el conductor abre Fatigue, **Then**
   "Today's events" dice "No events yet today."
6. **Given** cada estado del turno, **When** el conductor abre Fatigue,
   **Then** el botón principal es el mismo que hoy para ese estado, con la
   forma de píldora del diseño.

---

### User Story 4 - Compliance rediseñado (Priority: P4)

El conductor abre la pestaña Docs y ve el título "Compliance", cuántos
documentos tiene y, si alguno pide atención, un chip ámbar con la cuenta. Cada
documento es una tarjeta: el documento vigente es blanca con el chip "Valid";
el que vence pronto es ámbar, con los días que faltan, "Action needed" y el
botón "Upload renewed document". Debajo, una nota explica cuándo llegan los
avisos. "Add document" flota sobre la barra inferior.

**Why this priority**: Cambia la forma de las tarjetas, no su lógica.

**Independent Test**: Con un documento vigente y uno por vencer, abrir Docs y
comprobar las tarjetas contra el mockup 13.

**Acceptance Scenarios**:

1. **Given** un documento vigente y uno que vence en 32 días, **When** el
   conductor abre Docs, **Then** ve "2 documents" y el chip "1 needs
   attention".
2. **Given** un documento vigente, **When** se dibuja su tarjeta, **Then**
   muestra el chip "Valid", la fecha de vencimiento y cuánto falta ("in 1y
   1m").
3. **Given** un documento que vence en 32 días, **When** se dibuja su
   tarjeta, **Then** es ámbar, muestra "32 days", "Action needed" y el botón
   "Upload renewed document", que abre la renovación que ya existe.
4. **Given** un documento vencido, rechazado o pendiente de revisión, **When**
   se dibuja su tarjeta, **Then** muestra el mismo estado y la misma acción que
   hoy, con los colores nuevos (rojo para vencido o rechazado).
5. **Given** la pantalla Docs, **When** se dibuja, **Then** muestra la nota
   "How alerts work" con los avisos a 90, 60, 30, 14 y 7 días, y el botón
   flotante "Add document" abre el alta de documento que ya existe sin tapar
   la última tarjeta al hacer scroll.

---

### User Story 5 - Profile rediseñado (Priority: P5)

El conductor abre Profile y ve su tarjeta (iniciales y nombre) con tres
números: entregas del mes, rating y antigüedad. Debajo están sus datos
personales (email, teléfono, contacto de emergencia), su vehículo (marca,
modelo, año, matrícula, tipo, capacidad, GVM y altura de carga), sus
preferencias, la fila "My incidents" y, al final, "Sign out" y la versión de
la app. Todo con el estilo del diseño, sin el botón ni la fila "Settings" del
mockup.

**Why this priority**: Es la pantalla que menos se usa durante el día.

**Independent Test**: Con un conductor y un vehículo de prueba, abrir Profile
y comprobar cada bloque contra el mockup 14.

**Acceptance Scenarios**:

1. **Given** un conductor con 0 entregas este mes, **When** abre Profile,
   **Then** la tarjeta muestra "0" con la etiqueta "This month", el rating como
   `—` y la antigüedad ("11mo").
2. **Given** la fila del email, **When** se dibuja, **Then** muestra el email
   sin chevron, y tocarla no hace nada.
3. **Given** un conductor sin contacto de emergencia, **When** abre Profile,
   **Then** la fila dice "Not set" en solo lectura, sin botón "Add". La
   tarjeta del conductor no muestra "Edit profile" y la fila del teléfono no
   lleva chevron.
4. **Given** un vehículo sin GVM ni altura de carga, **When** se dibuja su
   tarjeta, **Then** esos datos muestran `—` y los demás se ven completos.
5. **Given** Profile, **When** se dibuja, **Then** no muestra el botón de
   ajustes de la cabecera ni la fila "Settings", y no abre ninguna pantalla
   nueva.
6. **Given** las preferencias de hoy (avisos push, ubicación en segundo plano
   e idioma), **When** el conductor abre Profile, **Then** las encuentra en
   Profile con el estilo de las tarjetas del diseño, y cambiarlas funciona
   igual que hoy.
7. **Given** la fila "My incidents", **When** el conductor la toca, **Then**
   abre la lista de sus incidentes, igual que hoy.
8. **Given** el final de Profile, **When** el conductor toca "Sign out",
   **Then** cierra sesión igual que hoy, y debajo se ve la versión de la app.

---

### Edge Cases

- Un nombre de conductor, un suburbio o una dirección tres veces más largos
  que los del mockup no rompen la tarjeta: el texto pasa a otra línea o se
  corta con puntos suspensivos, nunca se sale ni tapa otro elemento.
- A 360 px de ancho, los dos datos de la tarjeta principal de Home, los tres
  de Fatigue y las siete barras de la semana caben sin scroll horizontal.
- Un día con una sola orden no muestra la tarjeta "N more orders".
- Con la letra del sistema al 130%, ningún texto se superpone.
- Los estados de carga, vacío y error de cada pantalla (los de E7) siguen
  existiendo con el estilo nuevo. Un skeleton conserva la forma de las
  tarjetas nuevas.
- Sin señal, las pantallas que hoy funcionan offline siguen igual; el
  rediseño no cambia ningún comportamiento de red.
- La paleta nueva mantiene contraste suficiente a pleno sol: el texto sobre la
  tarjeta verde de Home y sobre las franjas ámbar cumple el mínimo de
  contraste.

## Requirements _(mandatory)_

### Functional Requirements

**Paleta, tokens y documentación**

- **FR-001**: La app MUST usar la paleta del diseño nuevo: acento
  `#0F5C42`, acento presionado `#0B4A35`, tinte de acento `#E1F0E9`, fondo
  `#F3F6F4`, superficie `#FFFFFF`, texto `#0E1A14` y texto secundario
  `#55655C`.
- **FR-002**: Los estados semánticos MUST conservar su significado (verde
  válido o completado, ámbar atención próxima, rojo bloqueante, azul en
  progreso) y tomar los valores del diseño: advertencia con fondos `#FFF1D6`
  y `#FFF6E3`, texto `#6B4200` y botón `#8A5300`; información con fondo
  `#E9F0FF` y texto `#1E3FA8`; peligro `#B42318`.
- **FR-003**: Ningún componente MUST usar un color fuera de los tokens, y
  ningún elemento de la app MUST conservar el azul de acento anterior.
- **FR-004**: Las tarjetas MUST usar radio 24, la tarjeta principal de cada
  pantalla 28, los chips entre 12 y 16, y los botones forma de píldora.
- **FR-005**: `design-system.md` MUST describir la paleta, los radios y la
  barra inferior nuevos, y cada valor MUST coincidir con los tokens.
- **FR-006**: Los HTML y PNG del diseño MUST reemplazar a los mockups 10, 12,
  13 y 14 en `docs/mockups/`, con una nota junto a cada uno que liste lo que
  la pantalla construida no muestra (los tiempos de manejo en Home) o muestra
  distinto (el chip de Fatigue, la etiqueta "This month", los datos personales
  de solo lectura sin "Edit profile", y Profile sin "Settings" pero con
  Preferences, "My incidents" y la versión).
- **FR-007**: Las reglas del conductor que maneja MUST seguir valiendo sobre
  el diseño: área táctil de al menos 60 px (el diseño pide 44) y al menos
  16 px para todo texto que el conductor tenga que leer.

**Pantallas sin rediseño**

- **FR-008**: Sign in, el detalle de orden, la orden en curso, el rechazo de
  orden, los pasos del POD, Notifications y las pantallas de incidentes MUST
  conservar su disposición y cambiar solo sus colores a la paleta nueva. El
  fondo de Sign in MUST usar los verdes de la marca.
- **FR-009**: La barra inferior MUST ser una píldora flotante con la pestaña
  activa sobre el tinte del acento, y MUST conservar los puntos de aviso que
  muestra hoy.

**Home**

- **FR-010**: La cabecera de Home MUST mostrar la fecha, el saludo con el
  nombre del conductor, el botón de incidente (rojo, abre el reporte de
  incidente) y la campana de notificaciones con su punto de no leídos.
- **FR-011**: La tarjeta principal MUST mostrar el estado del día, la cantidad
  de órdenes, la primera recogida y la distancia total. MUST NOT mostrar
  tiempo de manejo.
- **FR-012**: La distancia total MUST ser la suma de las distancias estimadas
  de las órdenes del día, y MUST mostrar `—` si alguna de ellas no tiene
  distancia.
- **FR-013**: La tarjeta de la orden siguiente MUST mostrar su etiqueta de
  estado, su número, su hora, recogida y entrega (suburbio y dirección) y su
  distancia si la tiene. MUST NOT mostrar minutos.
- **FR-014**: Con más de una orden, las demás MUST mostrarse resumidas en una
  tarjeta con su cantidad y sus números. Tocar esa tarjeta o "See all" MUST
  desplegarlas en Home con su tarjeta completa y ocultar el resumen. MUST NOT
  abrir otra pantalla.
- **FR-015**: El aviso de documento por vencer MUST mostrarse como franja
  ámbar con el botón "Renew", con la misma regla que decide hoy qué documento
  se avisa.

**Fatigue**

- **FR-016**: El chip de Fatigue MUST mostrar el nivel del semáforo de fatiga
  (menos de 9 h, de 9 a 11 h, más de 11 h) con su color y un texto propio para
  cada nivel. Ningún texto MUST afirmar cumplimiento de la HVNL ni de otra
  norma.
- **FR-017**: Las barras de "This week" MUST mostrar las horas de cada día que
  devuelve el resumen semanal de fatiga, resaltar el día de hoy y mostrar el
  total contra el límite de 72 h.
- **FR-018**: El anillo, los tres datos, los eventos de hoy y el botón
  principal MUST mostrar la misma información y las mismas acciones que hoy.

**Compliance**

- **FR-019**: La pantalla Docs MUST mostrar el título "Compliance", la cantidad
  de documentos y, si alguno pide atención, un chip con la cuenta.
- **FR-020**: Cada tarjeta de documento MUST mostrar su estado con chip y
  texto, su vencimiento y, cuando corresponde, su acción, con la misma regla
  de estados que hoy. La tarjeta de un documento por vencer MUST ser ámbar.
- **FR-021**: "Add document" MUST ser un botón flotante sobre la barra
  inferior que no tape contenido al final del scroll.

**Profile**

- **FR-022**: La tarjeta del conductor MUST mostrar sus iniciales, su nombre y
  tres números: entregas del mes en curso con la etiqueta
  "This month", el rating como `—` y la antigüedad.
- **FR-023**: Los datos personales MUST ser de solo lectura: las filas de
  email, teléfono y contacto de emergencia MUST NOT llevar chevron ni botón, y
  la tarjeta del conductor MUST NOT mostrar "Edit profile". Sin contacto de
  emergencia, la fila MUST decir "Not set".
- **FR-024**: La tarjeta del vehículo MUST mostrar marca, modelo, año,
  matrícula, tipo, capacidad en pallets, GVM y altura de carga, con `—` para
  los que falten.
- **FR-025**: Profile MUST conservar Preferences, la fila "My incidents",
  "Sign out" y la versión de la app, con el estilo del diseño. MUST NOT
  mostrar el botón de ajustes de la cabecera ni la fila "Settings" del
  mockup, y el rediseño MUST NOT agregar pantallas.

**Comportamiento**

- **FR-026**: El rediseño MUST NOT cambiar qué pide la app a la API, ni
  agregar endpoints, ni cambiar ningún flujo, salvo lo decidido en las
  aclaraciones.
- **FR-027**: Cada pantalla rediseñada MUST conservar sus estados de carga,
  vacío, error y pendiente de sincronizar, con el estilo nuevo.

### Key Entities

- **Paleta de la app**: los colores con nombre (acento, fondo, superficie,
  textos, estados semánticos) que usan todos los componentes. Vive en los
  tokens y se documenta en `design-system.md`.
- **Nivel de fatiga**: verde, ámbar o rojo según las horas del turno. Ya lo
  calcula la app; el chip nuevo lo muestra.
- **Distancia del día**: la suma de las distancias estimadas de las órdenes
  de hoy, o "sin dato" si falta alguna.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Ninguna pantalla de la app muestra el azul de acento anterior:
  cero apariciones de sus valores fuera de los tokens de estado "en
  progreso".
- **SC-002**: Las cuatro pantallas rediseñadas pasan la revisión visual
  contra su mockup nuevo, sin diferencias fuera de las anotadas junto al
  mockup.
- **SC-003**: Las pantallas sin rediseño conservan su disposición: sus
  capturas cambian solo en color.
- **SC-004**: Todo texto cumple contraste 4.5:1 (3:1 si mide 24 px o más) y
  todo control mide al menos 60 px, en 393×852 y en 360×800.
- **SC-005**: Ningún texto de la app afirma que el conductor cumple la HVNL.
- **SC-006**: La app hace las mismas llamadas a la API antes y después del
  rediseño.

## Assumptions

- Prevalecen las reglas del producto (`docs/CLAUDE_MOBILE.md`) sobre la guía
  del diseño, como manda el orden de `CLAUDE.md`. Por eso los controles miden
  al menos 60 px y no 44, aunque el diseño se vea algo más alto en algunos
  botones.
- La fuente sigue siendo Inter, ya incluida en la app. El diseño usa los pesos
  400 a 700.
- El verde de "válido" usa el tinte y el texto del acento, como el chip
  "Valid" del mockup 13. El estado "en progreso" usa el azul de información
  del diseño. Así el verde de marca y el azul siguen sin confundirse con
  ámbar o rojo.
- El fondo de Sign in pasa a un degradado entre el verde oscuro y el acento;
  el diseño no incluye Sign in.
- El color del avatar del perfil es decorativo y sale de la paleta; no
  depende del conductor.
- El panel de administración no cambia. El semáforo conserva los mismos
  significados que comparte con él, aunque cambien los tonos en la app.
- Las capturas de referencia del proyecto cambian en casi todas las
  pantallas; las acepta una persona desde el PR de cada historia.
