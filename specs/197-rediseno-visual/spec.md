# Feature Specification: Rediseño visual

**Feature Branch**: `spec-197`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "Rediseño visual de la app. Tengo un diseño nuevo aprobado por el dueño para Home, Fatigue, Compliance y Profile, en ../truckconnect-mobile-ref/rediseno-2026-12-09/ (HTML y PNG de cada pantalla, y LEEME.md con la guía de estilo y las decisiones). El acento pasa de azul a verde en toda la app. Las pantallas que no están en el diseño (login, detalle de orden, POD, incidentes, notificaciones) mantienen su layout con los colores nuevos. Los mockups nuevos reemplazan a los de esas cuatro pantallas en docs/mockups y hay que actualizar design-system.md y los tokens. Si el diseño muestra datos que la API no da, dime cuáles antes de seguir."

## Clarifications

### Session 2026-12-09

- Q: ¿El diseño agrega elementos que la app no tiene hoy? → A: No. Corrección del dueño: "Todo es igual, las pantallas que te pasé son un boceto de nuestras pantallas, entonces hay que ponerlas bien bonitas pero no agregarles cosas nuevas que nunca definimos." Cada pantalla conserva exactamente el contenido, los textos y las funciones que tiene hoy en `main`; solo cambia el estilo. Lo que el boceto muestra y la app no tiene no se agrega. Lo que la app tiene y el boceto no muestra se conserva con el estilo nuevo. Esta regla reemplaza a las decisiones anteriores que agregaban o cambiaban contenido: los totales y tiempos de Home, el botón de incidente en la cabecera, "See all" y el despliegue de órdenes, el chip del semáforo en Fatigue, la etiqueta "This month" en Profile y la pantalla de ajustes.
- Q: ¿De dónde salen las barras de "This week" en Fatigue? → A: Del resumen semanal de fatiga (`/fatigue/week-summary`), como hoy.
- Q: ¿Prevalecen las reglas del producto sobre la guía del boceto? → A: Sí. Área táctil de al menos 60 px (el boceto pide 44) y al menos 16 px para el texto que el conductor lee.
- Q: ¿Qué colores toman Sign in y los estados? → A: Sign in pasa a un degradado entre el verde oscuro y el acento. "Válido" usa el tinte y el texto del acento; "en progreso" usa el azul de información del boceto.

## User Scenarios & Testing _(mandatory)_

El dueño aprobó un boceto nuevo para las cuatro pantallas de las pestañas:
Home, Fatigue, Compliance (la pestaña Docs) y Profile. El boceto dibuja esas
mismas pantallas con otra cara: el acento pasa de azul a verde oscuro en toda
la app, las tarjetas son más redondeadas, los botones son píldoras y la barra
inferior flota.

El boceto es una referencia de estilo, no de contenido. Muestra datos de
ejemplo y algunos elementos que la app no tiene (tiempos de manejo, "See all",
"Edit profile", "Settings"). Esos elementos no se construyen. La regla es una
sola: **cada pantalla conserva lo que muestra y lo que hace hoy en `main`, con
el estilo del boceto.** No cambia ningún texto, ninguna acción, ningún dato que
la app pide a la API ni ningún estado de carga, vacío, error o pendiente de
sincronizar.

La fuente del boceto es `../truckconnect-mobile-ref/rediseno-2026-12-09/`
(fuera del repo). La spec la trae al repo: sus HTML y PNG reemplazan a
`docs/mockups/10_driver_home`, `12_driver_fatigue`, `13_driver_compliance` y
`14_driver_profile`. Junto a cada uno va una nota con la tabla de abajo: qué
elementos del boceto no se construyen y qué elementos de la app el boceto no
dibuja. Así la revisión visual compara el estilo y no marca esas diferencias
como defectos.

### Elementos del boceto contra la app de hoy

Comparación hecha contra `main` el 2026-12-09. "Queda" quiere decir: con su
contenido, texto y comportamiento de hoy, en el estilo del boceto.

**Home (boceto 10)**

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

**Fatigue (boceto 12)**

| Elemento del boceto | ¿Existe hoy? | Decisión |
| --- | --- | --- |
| Título "Fatigue" | Sí | Queda |
| "Standard Hours" y "HVNL compliant" | Sí, como subtítulo "Standard Hours · HVNL compliant" | Queda con su texto de hoy |
| Anillo con estado, horas y "of 12h shift limit" | Sí, con el color del semáforo | Queda |
| Datos "Remaining", "Next break", "This week" | Sí ("Next break in") | Quedan con sus textos de hoy |
| Botón "Start Day" | Sí, junto con "Take Break", "End Break" y "End Day" | Queda |
| "Today's events" con "No events yet today." | Sí | Queda |
| "This week" con barras por día y total | Sí | Queda |

Lo que Fatigue tiene y el boceto no dibuja, y se conserva: el rango de fechas
y "Total worked" de la semana, las marcas "Watch" y "High", la confirmación
"End your day?" y los mensajes de error de las acciones.

**Compliance (boceto 13)**

| Elemento del boceto | ¿Existe hoy? | Decisión |
| --- | --- | --- |
| Título "Compliance" | Sí | Queda |
| "2 documents" | Sí, como "Your documents · N total" | Queda con su texto de hoy |
| Chip "1 needs attention" | Sí, como aviso "N documents need attention" | Queda con su texto de hoy |
| Tarjeta con ícono, nombre, chip "Valid", vencimiento y tiempo restante | Sí | Queda |
| Tarjeta ámbar con días, "Action needed" y "Upload renewed document" | Sí | Queda |
| "How alerts work" | Sí | Queda con su texto de hoy |
| Botón flotante "Add document" | Sí, como botón "+" en la cabecera | Queda como hoy, en su lugar |

Lo que Compliance tiene y el boceto no dibuja, y se conserva: la sección del
vehículo, los estados "Expired", "Rejected", "Under review" y "Upload again",
y el vacío "No documents yet" con "Add your first document".

**Profile (boceto 14)**

| Elemento del boceto | ¿Existe hoy? | Decisión |
| --- | --- | --- |
| Botón de ajustes en la cabecera | No | Se quita |
| Avatar con iniciales y nombre | Sí | Queda |
| "Edit profile" | No | Se quita |
| "Deliveries", "Rating" y "With us" | Sí | Quedan con sus etiquetas y valores de hoy |
| Filas de email y teléfono | Sí, sin chevron | Quedan sin chevron |
| Contacto de emergencia "Not set" | Sí | Queda |
| Botón "Add" del contacto de emergencia | No | Se quita |
| Vehículo: marca, modelo, año, matrícula, tipo, capacidad, GVM, altura de carga | Sí | Queda |
| Fila "Settings" | No | Se quita |
| "Sign out" | Sí | Queda |

Lo que Profile tiene y el boceto no dibuja, y se conserva: el ABN y la
licencia en la tarjeta del conductor, la sección "Preferences" con
"Background location", la sección "Reports" con "My incidents", el vacío "No
vehicle on file" y la versión de la app.

### User Story 1 - La app entera con la identidad nueva (Priority: P1)

El conductor abre la app y todo lo que ve usa la paleta nueva: el verde como
acento, el fondo verdoso claro y el texto casi negro con un tono verde. Lo ve
también en las pantallas que no están en el boceto: Sign in, el detalle de
orden, la orden en curso, el rechazo de una orden, los pasos del POD,
Notifications y las pantallas de incidentes. Esas pantallas conservan su
disposición y solo cambian sus colores. La barra inferior pasa a ser una
píldora flotante, con la pestaña activa sobre fondo tintado.

**Why this priority**: Es la base de las demás. Sin la paleta en los tokens,
cada pantalla traería sus propios colores y la app quedaría con dos
identidades a la vez.

**Independent Test**: Recorrer cada pantalla que no está en el boceto y
comprobar que ningún elemento usa el azul anterior, que el acento es el verde
nuevo y que la disposición y los textos son los de antes.

**Acceptance Scenarios**:

1. **Given** cualquier pantalla de la app, **When** se dibuja, **Then** sus
   acciones principales, enlaces, foco y pestaña activa usan el acento verde, y
   ningún elemento usa el azul de acento anterior.
2. **Given** Sign in, **When** se dibuja, **Then** conserva su disposición y
   sus textos, y su fondo usa el degradado verde en lugar del celeste.
3. **Given** el detalle de orden, la orden en curso, el rechazo, el POD,
   Notifications o una pantalla de incidentes, **When** se dibuja, **Then**
   conserva su disposición y sus textos con los colores nuevos.
4. **Given** una orden en curso, **When** aparece su estado, **Then** se
   marca con el azul de información de la paleta nueva, junto a su etiqueta.
5. **Given** la barra inferior, **When** una pestaña está activa, **Then** se
   ve como píldora flotante con la pestaña activa sobre el tinte, y los puntos
   de aviso aparecen en los mismos casos que hoy.
6. **Given** `design-system.md`, **When** se lee después del cambio, **Then**
   describe la paleta, los radios y la barra nuevos, y cada valor coincide con
   los tokens.

---

### User Story 2 - Home con el estilo nuevo (Priority: P2)

El conductor abre Home y ve lo mismo que hoy, con la cara del boceto: la
cabecera "Home" con la campana, los avisos de compliance y de incidentes, el
botón "Report incident", la fecha y "Your day", la tarjeta del día (verde,
como la del boceto) y la lista de todas las órdenes de hoy.

**Why this priority**: Es la pantalla que el conductor abre cada mañana.

**Independent Test**: Con un día de tres órdenes de prueba, abrir Home y
comprobar que muestra los mismos textos y acciones que `main`, con el estilo
del boceto 10 y sin ningún elemento marcado "Se quita" en la tabla.

**Acceptance Scenarios**:

1. **Given** un día con tres órdenes sin empezar, **When** el conductor abre
   Home, **Then** la tarjeta del día muestra "Ready to start", "3 orders
   today", la primera recogida y "Start Day", sobre fondo verde, sin
   distancias ni tiempos.
2. **Given** las órdenes del día, **When** se dibuja la lista, **Then** se ven
   todas, cada una con su etiqueta, número, hora, recogida, entrega, pallets y
   kg, sin "See all", sin "N more orders" y sin km ni minutos.
3. **Given** un documento que vence pronto, **When** el conductor abre Home,
   **Then** ve el aviso con su texto de hoy como franja ámbar, sin botón
   "Renew", y al tocarlo se abre Docs.
4. **Given** la cabecera, **When** se dibuja, **Then** dice "Home" (sin
   saludo) y muestra la campana con su punto de no leídos.
5. **Given** el botón "Report incident", **When** el conductor lo toca,
   **Then** abre el reporte de incidente igual que hoy, desde el mismo lugar.
6. **Given** una orden en curso, el día terminado, un día sin órdenes o un
   error de carga, **When** el conductor abre Home, **Then** ve los mismos
   casos y textos que hoy, con el estilo nuevo.

---

### User Story 3 - Fatigue con el estilo nuevo (Priority: P3)

El conductor abre Fatigue y ve lo mismo que hoy con la cara del boceto: el
subtítulo "Standard Hours · HVNL compliant", el anillo con el estado y el
color del semáforo, los tres datos, el botón de la acción que toca, los
eventos de hoy y las barras de la semana.

**Why this priority**: Es la pantalla de seguridad del conductor. Su lógica
no cambia.

**Independent Test**: Con estados de fatiga de prueba (fuera de turno, menos
de 9 h, entre 9 y 11 h, más de 11 h), abrir Fatigue y comprobar los mismos
textos y acciones que `main` con el estilo del boceto 12.

**Acceptance Scenarios**:

1. **Given** un conductor fuera de turno, **When** abre Fatigue, **Then** ve
   el anillo con "Off duty", las horas y el límite de 12 h, los datos
   "Remaining", "Next break in" y "This week", y "Start Day" como píldora.
2. **Given** menos de 9 h, de 9 a 11 h o más de 11 h, **When** el conductor
   abre Fatigue, **Then** el anillo toma el color del semáforo de hoy, con los
   tonos nuevos.
3. **Given** horas en varios días, **When** el conductor abre Fatigue,
   **Then** las barras muestran las horas de cada día que da el resumen
   semanal, con el total, el rango de fechas y las marcas de hoy.
4. **Given** un día sin eventos, **When** el conductor abre Fatigue, **Then**
   "Today's events" dice "No events yet today."
5. **Given** cada estado del turno, **When** el conductor abre Fatigue,
   **Then** los botones, la confirmación de fin de día y los errores son los
   de hoy, con el estilo nuevo.

---

### User Story 4 - Compliance con el estilo nuevo (Priority: P4)

El conductor abre la pestaña Docs y ve lo mismo que hoy con la cara del
boceto: el título "Compliance" con el botón "+", "Your documents · N total",
el aviso de documentos que piden atención, las tarjetas de cada documento,
la sección del vehículo y "How alerts work".

**Why this priority**: Cambia la forma de las tarjetas, no su lógica.

**Independent Test**: Con un documento vigente y uno por vencer, abrir Docs y
comprobar los mismos textos y acciones que `main` con el estilo del boceto 13.

**Acceptance Scenarios**:

1. **Given** un documento vigente, **When** se dibuja su tarjeta, **Then**
   muestra su ícono, su nombre, "Valid", su vencimiento y el tiempo restante,
   en tarjeta blanca.
2. **Given** un documento que vence pronto, **When** se dibuja su tarjeta,
   **Then** es ámbar, con los días que faltan, "Action needed" y "Upload
   renewed document", que abre la renovación igual que hoy.
3. **Given** un documento vencido, rechazado o en revisión, **When** se dibuja
   su tarjeta, **Then** muestra el estado y la acción de hoy, en rojo si está
   vencido o rechazado.
4. **Given** la pantalla, **When** el conductor toca "+", **Then** abre el
   alta de documento igual que hoy, desde la cabecera.
5. **Given** un conductor sin documentos, **When** abre Docs, **Then** ve "No
   documents yet" y "Add your first document", como hoy.

---

### User Story 5 - Profile con el estilo nuevo (Priority: P5)

El conductor abre Profile y ve lo mismo que hoy con la cara del boceto: la
tarjeta con iniciales, nombre, licencia y ABN, y "Deliveries", "Rating" y
"With us"; sus datos personales; su vehículo; "Preferences" con "Background
location"; "Reports" con "My incidents"; "Sign out" y la versión.

**Why this priority**: Es la pantalla que menos se usa durante el día.

**Independent Test**: Con un conductor y un vehículo de prueba, abrir Profile
y comprobar los mismos textos y acciones que `main` con el estilo del boceto
14, sin "Edit profile", sin "Settings" y sin "Add".

**Acceptance Scenarios**:

1. **Given** un conductor, **When** abre Profile, **Then** la tarjeta muestra
   sus iniciales, nombre, licencia y ABN, y "Deliveries", "Rating" y "With
   us" con los valores de hoy.
2. **Given** los datos personales, **When** se dibujan, **Then** email,
   teléfono y contacto de emergencia ("Not set" si falta) son de solo lectura,
   sin chevron y sin botón "Add".
3. **Given** un vehículo, **When** se dibuja su tarjeta, **Then** muestra los
   mismos datos que hoy (marca, modelo, año, matrícula, tipo, capacidad, GVM y
   altura de carga).
4. **Given** "Background location" y "My incidents", **When** el conductor los
   toca, **Then** hacen lo mismo que hoy.
5. **Given** Profile, **When** se dibuja, **Then** no muestra "Edit profile",
   el botón de ajustes ni la fila "Settings", y "Sign out" cierra sesión igual
   que hoy, con la versión debajo.

---

### Edge Cases

- Un nombre de conductor, un suburbio o una dirección tres veces más largos
  que los del boceto no rompen la tarjeta: el texto pasa a otra línea o se
  corta con puntos suspensivos, nunca se sale ni tapa otro elemento.
- A 360 px de ancho, la tarjeta del día, los tres datos de Fatigue y las siete
  barras de la semana caben sin scroll horizontal.
- Con la letra del sistema al 130%, ningún texto se superpone.
- Los estados de carga, vacío, error y pendiente de sincronizar de cada
  pantalla siguen existiendo con el estilo nuevo, y un skeleton toma la forma
  de las tarjetas nuevas.
- El texto sobre la tarjeta verde de Home y sobre las franjas ámbar cumple el
  contraste mínimo a pleno sol.

## Requirements _(mandatory)_

### Functional Requirements

**Regla general**

- **FR-001**: Cada pantalla MUST conservar exactamente el contenido, los
  textos, las acciones y los estados que tiene hoy en `main`. Solo cambia el
  estilo.
- **FR-002**: Los elementos del boceto que la tabla marca "Se quita" MUST NOT
  construirse.
- **FR-003**: La app MUST NOT cambiar qué pide a la API.

**Paleta, tokens y documentación**

- **FR-004**: La app MUST usar la paleta del boceto: acento `#0F5C42`, acento
  presionado `#0B4A35`, tinte de acento `#E1F0E9`, fondo `#F3F6F4`,
  superficie `#FFFFFF`, texto `#0E1A14` y texto secundario `#55655C`.
- **FR-005**: Los estados semánticos MUST conservar su significado (verde
  válido, ámbar atención próxima, rojo bloqueante, azul en progreso) y tomar
  los valores del boceto: advertencia con fondos `#FFF1D6` y `#FFF6E3`, texto
  `#6B4200` y botón `#8A5300`; información con fondo `#E9F0FF` y texto
  `#1E3FA8`; peligro `#B42318`. "Válido" MUST usar el tinte y el texto del
  acento.
- **FR-006**: Los componentes MUST NOT usar colores fuera de los tokens, y la
  app MUST NOT conservar el azul de acento anterior en ningún elemento.
- **FR-007**: Las tarjetas MUST usar radio 24, la tarjeta principal de cada
  pantalla 28, los chips entre 12 y 16, y los botones forma de píldora.
- **FR-008**: El área táctil MUST medir al menos 60 px y el texto que el
  conductor lee al menos 16 px, aunque el boceto use medidas menores.
- **FR-009**: `design-system.md` MUST describir la paleta, los radios y la
  barra inferior nuevos, y cada valor MUST coincidir con los tokens.
- **FR-010**: Los HTML y PNG del boceto MUST reemplazar a los mockups 10, 12,
  13 y 14 en `docs/mockups/`, cada uno con una nota que copie su tabla de
  "Elementos del boceto contra la app de hoy".

**Pantallas**

- **FR-011**: Sign in, el detalle de orden, la orden en curso, el rechazo de
  orden, los pasos del POD, Notifications y las pantallas de incidentes MUST
  conservar su disposición y cambiar solo sus colores. El fondo de Sign in
  MUST ser un degradado entre el verde oscuro y el acento.
- **FR-012**: La barra inferior MUST ser una píldora flotante con la pestaña
  activa sobre el tinte del acento, con los puntos de aviso de hoy.
- **FR-013**: Home, Fatigue, Compliance y Profile MUST tomar el estilo de su
  boceto (fondo, tarjetas, radios, chips, píldoras, jerarquía tipográfica)
  para cada elemento marcado "Queda", y conservar con ese estilo lo que la app
  tiene y el boceto no dibuja.
- **FR-014**: Cuando el boceto dibuja un elemento existente en otro lugar o
  con otro texto, el elemento MUST quedar en su lugar y con su texto de hoy.
  Es el caso del botón "Report incident" de Home y del botón "+" de Docs.

### Key Entities

- **Paleta de la app**: los colores con nombre (acento, fondo, superficie,
  textos, estados semánticos) que usan todos los componentes. Vive en los
  tokens y se documenta en `design-system.md`.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: El azul de acento anterior no aparece ni en los tokens ni en
  las pantallas.
- **SC-002**: Los textos visibles y las etiquetas de accesibilidad de cada
  pantalla son los mismos antes y después del rediseño.
- **SC-003**: Las cuatro pantallas del boceto pasan la revisión visual contra
  su mockup nuevo, sin diferencias fuera de las de su tabla.
- **SC-004**: Las pantallas fuera del boceto conservan su disposición: sus
  capturas cambian solo en color.
- **SC-005**: Todo texto cumple contraste 4.5:1 (3:1 si mide 24 px o más) y
  todo control mide al menos 60 px, en 393×852 y en 360×800.
- **SC-006**: La app hace las mismas llamadas a la API antes y después.

## Assumptions

- La fuente sigue siendo Inter, ya incluida en la app; el boceto usa los
  pesos 400 a 700.
- El color del avatar del perfil es decorativo y sale de la paleta.
- El panel de administración no cambia, y el semáforo conserva los mismos
  significados que comparte con él.
- Las capturas de referencia del proyecto cambian en casi todas las
  pantallas; las acepta una persona desde el PR de cada historia.
