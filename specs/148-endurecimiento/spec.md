# Feature Specification: Endurecimiento

**Feature Branch**: `spec-148`

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "E7 Endurecimiento, según docs/plan-maestro.md" (épica E7: estados loading, empty y error parejos en todas las pantallas, auditoría del consumo contra `docs/openapi.json` y accesibilidad: contraste, targets de al menos 60px y texto de al menos 16pt)

## Clarifications

### Session 2026-12-03

- Q: ¿La app respeta el tamaño de letra que el conductor eligió en los ajustes de Android, y hasta qué escala? → A: Lo respeta hasta 130%; por encima deja de crecer. Las pantallas se prueban a esa escala en los dos viewports.
- Q: ¿E7 también corrige los defectos anotados en PRs anteriores que no son de estados, accesibilidad ni contrato? → A: Sí, los dos. Fatigue sigue el mockup 12 (título centrado, etiquetas en mayúsculas, "Next break in" en una línea) salvo la flecha de volver, porque es una pestaña. La prueba e2e lenta de `tests/pod-confirm.spec.ts` se estabiliza.
- Q: (al dividir en tareas) ¿Las historias se reparten por tipo de regla o por zona de la app? → A: Por zona. Las reglas comunes (E-1 a E-6, A-1 a A-4, C-1 y C-2) valen para toda pantalla; US1 cubre Sign in, Home, la orden y el POD; US2, Fatigue con su mockup; US3, Docs y Profile; US4, Notifications e Incidents con la revisión heurística; US5, la auditoría escrita. Así las historias no cambian los mismos archivos y ninguna recorre las 15 pantallas.

## User Scenarios & Testing _(mandatory)_

E1 a E6 construyeron la app pantalla por pantalla, cada una con su propio
equipo de estados. El resultado funciona, pero no es parejo: una pantalla dice
"Could not load your hours. Check your connection." y otra "Can't reach
TruckConnect. Check your connection and try again"; un skeleton se anuncia al
lector de pantalla y otro no; un selector cambia al tocarlo y otro no da
ninguna señal. El conductor no lee estas diferencias como detalles: las lee
como una app en la que no puede confiar mientras maneja.

E7 no agrega pantallas ni funciones. Recorre lo que ya existe y lo deja con
las mismas reglas en todas partes: `design-system.md` para lo visual y la
accesibilidad, `docs/openapi.json` para lo que la app pide y lo que espera
recibir. Lo que E7 encuentra y no puede arreglar sin cambiar el contrato o el
producto queda escrito, no se inventa.

Las pantallas que recorre son las de la app hoy: Sign in, Home, detalle de
orden, orden en curso, los tres pasos del POD, Fatigue, Docs (y el formulario
de documento), Profile, Notifications, Report incident, My incidents y el
detalle de un incidente.

### Lo que vale para toda pantalla

Las historias se reparten por zona de la app: cada una deja sus pantallas
cumpliendo estas reglas, con escenarios propios. Las piezas que todas usan
(los estados compartidos, sus textos, el tope de letra y la medición de
ergonomía) llegan antes de las historias, en la base común del plan.

- **E-1. Carga.** Mientras una pantalla o sección carga por primera vez, se
  ve un skeleton con la forma del contenido, que el lector de pantalla anuncia
  como carga. Nunca una pantalla en blanco ni un spinner suelto.
- **E-2. Vacío.** Si no hay nada que mostrar, una frase explica por qué y,
  cuando existe, el botón de la acción que sigue.
- **E-3. Error.** Si una carga falla, el mensaje dice qué no cargó y por qué,
  con el texto común de la app para cada caso: sin señal, TruckConnect no
  respondió, la cuenta no tiene permiso o demasiados intentos seguidos. Ofrece
  "Try again", salvo cuando reintentar no arregla nada. Al tocarlo y llegar
  bien la respuesta, se ven los datos sin salir de la pantalla. Sin red en la
  primera carga, la pantalla dice que no hay señal (no se queda cargando) y
  carga sola cuando vuelve la red.
- **E-4. Secciones.** Si falla una sola sección, solo ella muestra su error;
  las demás siguen con sus datos. Si fallan todas, se ve un solo error.
- **E-5. Recarga.** Si una recarga falla con datos ya mostrados, el conductor
  sigue viendo sus datos, no un error a pantalla completa.
- **E-6. Pending sync.** Lo que espera en la cola offline se marca "Pending
  sync" con el mismo aspecto en todas las pantallas.
- **A-1. Tocar.** Todo lo que se toca mide al menos 60×60px en 393×852 y en
  360×800, y muestra un estado presionado; deshabilitado se ve distinto.
- **A-2. Leer.** Todo texto que el conductor necesita para decidir o actuar
  mide al menos 16px, con contraste de al menos 4.5:1 (3:1 desde 24px).
  Ningún estado se distingue solo por el color.
- **A-3. Letra del sistema.** Con la letra de Android en 130% o más, el texto
  crece hasta 130% y no más, y nada se corta, se superpone ni genera scroll
  horizontal en los dos viewports. Lo mismo con contenido tres veces más largo
  de lo esperado.
- **A-4. Lector de pantalla.** Cada control dice qué es y qué hace; lo que
  cambia sin que el conductor lo toque se anuncia. El chequeo automático de
  accesibilidad no reporta hallazgos en ningún estado.
- **C-1. Enums.** Cada valor de un enum del contrato que la pantalla muestra
  tiene su etiqueta; un valor que el contrato no declara se ve con una
  etiqueta neutra y la pantalla sigue funcionando.
- **C-2. Errores del contrato.** Cada error que el contrato documenta para un
  endpoint que la pantalla usa (400, 401, 403, 404 y 429) tiene un mensaje que
  dice qué hacer. Un 401 tras el refresh fallido vuelve a Sign in, sin otro
  error encima.

### User Story 1 - Sign in, Home, la orden y el POD siguen las reglas comunes (Priority: P1)

Es el camino de todos los días: entrar, ver el día, abrir una orden, llevarla
y entregar con POD. El conductor lo recorre muchas veces por jornada, a
menudo en un dock o un sótano sin señal, y es donde un estado raro más le
cuesta.

**Why this priority**: es la zona de las reglas críticas 2 y 3 de
`docs/CLAUDE_MOBILE.md` (el conductor maneja; offline primero).

**Independent Test**: con el back simulado, se fuerza en Home, el detalle de
orden, la orden en curso y los tres pasos del POD la carga lenta, la
respuesta vacía, cada tipo de error y la recarga fallida; en Sign in, la falta
de red y el error del servidor. Cada estado tiene su captura en los dos
viewports y a 130%, y pasa la medición de ergonomía y el chequeo de
accesibilidad.

**Acceptance Scenarios**:

1. **Given** Home cargando, **When** el conductor la abre, **Then** ve un
   skeleton que se anuncia como carga (E-1).
2. **Given** un día sin órdenes, **When** Home termina de cargar, **Then** ve
   la frase de vacío y "Start Day" si el día no empezó (E-2).
3. **Given** el teléfono sin red, **When** abre Home o una orden por primera
   vez, **Then** el mensaje dice que no hay señal, con el texto común, y la
   pantalla carga sola al volver la red (E-3).
4. **Given** el back responde 500 al abrir una orden, **When** carga, **Then**
   el mensaje dice que TruckConnect no respondió y "Try again" la vuelve a
   pedir (E-3).
5. **Given** una orden que ya no es del conductor (404), **When** la abre,
   **Then** el mensaje lo dice y ofrece volver, sin "Try again" (E-3, C-2).
6. **Given** Home con órdenes y una recarga que falla, **When** el conductor
   tira para recargar, **Then** sigue viendo sus órdenes (E-5).
7. **Given** un cambio de estado o un POD en la cola, **When** mira Home o la
   orden, **Then** ve "Pending sync" con el aspecto común (E-6).
8. **Given** Sign in sin red o con el servidor caído, **When** intenta entrar,
   **Then** ve el texto común del caso, no uno propio de Sign in (E-3).
9. **Given** cualquiera de estas pantallas en cualquier estado, **When** se
   mide, **Then** cumple A-1 a A-4, también a 130%.
10. **Given** un estado de orden que el contrato no declara, **When** llega,
    **Then** la tarjeta y el detalle muestran la etiqueta neutra (C-1).

---

### User Story 2 - Fatigue sigue las reglas comunes y su mockup (Priority: P1)

El conductor mira Fatigue para saber cuánto le queda antes de un break o del
fin del día. Hoy, si falla la semana, el error puede tapar el ring, y la
pantalla se aparta del mockup 12 en el título y las etiquetas de los stats.

**Why this priority**: es la pantalla de la regla HVNL. Si no se lee de una
mirada, el conductor puede pasarse de horas.

**Independent Test**: con el back simulado, se fuerza el fallo de cada
sección (estado, eventos de hoy, semana) por separado y de todas juntas, y se
comparan las capturas con el mockup 12 en los dos viewports y a 130%.

**Acceptance Scenarios**:

1. **Given** Fatigue cargando, **When** el conductor la abre, **Then** cada
   sección muestra su skeleton, anunciado como carga (E-1).
2. **Given** falla solo la semana, **When** carga, **Then** el ring y los
   eventos de hoy se ven, y solo la tarjeta de la semana muestra su error y
   "Try again" (E-4).
3. **Given** fallan las tres secciones, **When** carga, **Then** se ve un
   solo error con un solo "Try again" (E-4).
4. **Given** un día sin eventos y una semana sin horas, **When** carga,
   **Then** cada sección muestra su frase de vacío (E-2).
5. **Given** Fatigue con datos en 360×800, **When** se compara con el mockup
   12, **Then** el título está centrado, las etiquetas de los stats van en
   mayúsculas y "Next break in" ocupa una sola línea. No hay flecha de
   volver, porque Fatigue es una pestaña.
6. **Given** cualquier estado de Fatigue, **When** se mide, **Then** cumple
   A-1 a A-4, también a 130%.

---

### User Story 3 - Docs y Profile siguen las reglas comunes (Priority: P2)

El conductor revisa sus documentos, sube uno renovado y mira su perfil.
Pasa pocas veces por semana, pero es donde un documento vencido le bloquea el
trabajo.

**Why this priority**: menos frecuente que US1 y US2, pero el bloqueo por
compliance depende de que estas pantallas se entiendan.

**Independent Test**: con el back simulado, se fuerzan en Docs, el
formulario de documento y Profile los estados de E-1 a E-5, y se comprueba
el estado presionado del selector de tipo de documento. Cada estado tiene su
captura en los dos viewports y a 130%.

**Acceptance Scenarios**:

1. **Given** Docs sin documentos, **When** carga, **Then** ve "No documents
   yet" con el botón para subir uno (E-2).
2. **Given** el back responde 403 al pedir los documentos, **When** carga,
   **Then** el mensaje dice que la cuenta no tiene permiso, no que falta señal
   (E-3, C-2).
3. **Given** Profile con la cuenta cargada y las estadísticas fallidas,
   **When** carga, **Then** se ve la cuenta y solo las estadísticas muestran
   su error (E-4).
4. **Given** el selector de tipo de documento, **When** el conductor toca una
   opción, **Then** ve un estado presionado (A-1).
5. **Given** un estado de documento que el contrato no declara, **When**
   llega, **Then** se ve la etiqueta neutra (C-1).
6. **Given** un 429 al subir un documento, **When** ocurre, **Then** el
   mensaje pide esperar y no se pierde lo que el conductor cargó (C-2).
7. **Given** cualquier estado de estas pantallas, **When** se mide, **Then**
   cumple A-1 a A-4, también a 130%.

---

### User Story 4 - Notifications e Incidents siguen las reglas comunes y se ven como el resto (Priority: P2)

Notifications, Report incident, My incidents y el detalle de un incidente no
tienen mockup. Además de las reglas comunes, el conductor no debería notar
cuáles lo tenían: mismos tokens, mismo radio, mismo ritmo de espacios, una
sola acción principal por pantalla.

**Why this priority**: la revisión visual de E5 y E6 aprobó estas pantallas
una por una; esta historia las mira juntas contra `design-system.md`.

**Independent Test**: con el back simulado, se fuerzan los estados de E-1 a
E-6 en las cuatro pantallas, incluido el error al cargar más en las listas.
El revisor visual pasa las nueve preguntas heurísticas de `design-system.md`
sobre cada una, en cada estado y en los dos viewports.

**Acceptance Scenarios**:

1. **Given** My incidents o Notifications con una página cargada, **When**
   falla la carga de la siguiente, **Then** la lista se queda y el error
   aparece al final con "Try again" (E-5).
2. **Given** My incidents sin reportes, **When** carga, **Then** ve "No
   incidents yet" con el botón "Report incident" (E-2).
3. **Given** un incidente en la cola, **When** se ve en My incidents, **Then**
   lleva "Pending sync" con el aspecto común (E-6).
4. **Given** un estado de incidente, un motivo o un tipo de notificación que
   el contrato no declara, **When** llega, **Then** se ve la etiqueta neutra
   (C-1).
5. **Given** cada una de las cuatro pantallas, **When** se revisa con las
   preguntas heurísticas de `design-system.md`, **Then** las nueve se
   responden que sí: espacios de la escala, radio de las tarjetas y una sola
   acción principal visible sin scroll.
6. **Given** cualquier estado de estas pantallas, **When** se mide, **Then**
   cumple A-1 a A-4, también a 130%.

---

### User Story 5 - La auditoría del contrato queda escrita (Priority: P2)

La oficina cambia algo en el back y la app no se rompe en silencio. Para eso
hace falta saber, endpoint por endpoint, qué usa la app, qué lee y cómo
reacciona a cada error, y que nadie pueda pedir al back por fuera del cliente
generado.

**Why this priority**: hoy no hay un fallo visible, pero es lo que más rompe
cuando el back evoluciona. Las historias de zona aplican C-1 y C-2 a sus
pantallas; esta deja el registro y el candado.

**Independent Test**: un documento lista cada endpoint que aparece en el
código; lint falla si un archivo fuera de las excepciones usa `fetch`; y cada
error documentado de cada endpoint tiene su prueba de clasificación.

**Acceptance Scenarios**:

1. **Given** el código de la app, **When** se busca cualquier pedido al back,
   **Then** todos pasan por el cliente generado. Las únicas excepciones son la
   subida a la URL prefirmada y la lectura de archivos locales en web, y
   quedan nombradas en la auditoría.
2. **Given** un archivo nuevo que llama a `fetch` fuera de esas excepciones,
   **When** corre lint, **Then** falla.
3. **Given** la auditoría, **When** se lee, **Then** tiene una fila por
   endpoint con la pantalla o el envío que lo usa, los campos que lee, los
   enums que muestra y el mensaje de cada error documentado.
4. **Given** la auditoría, **When** encuentra algo que la app necesita y el
   contrato no tiene, **Then** lo anota como hueco en `docs/plan-maestro.md`,
   sin inventar campos ni endpoints.

---

### Edge Cases

- Una pantalla que carga varias consultas a la vez y todas fallan: muestra un
  solo error con un solo "Try again", no uno por sección.
- Un "Try again" tocado varias veces seguidas: pide una vez, no varias.
- La red vuelve sola mientras la pantalla muestra el error: la pantalla puede
  recargar sola, pero nunca pierde lo que el conductor estaba escribiendo
  (un formulario de incidente o de documento a medio llenar).
- Un error al cargar más elementos de una lista larga (My incidents,
  Notifications): la lista ya cargada se queda, y el error aparece al final,
  con su "Try again".
- Un 403 porque la cuenta perdió el rol DRIVER o está suspendida: la app no
  lo trata como un error de red.
- Un 429 porque la app pidió demasiado en poco tiempo: el mensaje pide
  esperar un momento, no culpa a la señal.
- Un texto muy largo dentro de un botón: el botón crece en alto, no corta la
  acción.

## Requirements _(mandatory)_

### Functional Requirements

**Estados de las pantallas**

- **FR-001**: Toda pantalla o sección que carga datos del back MUST mostrar un
  skeleton mientras carga por primera vez, con un rol y una etiqueta que el
  lector de pantalla anuncia. Un indicador pequeño sigue permitido solo para
  "cargar más" al final de una lista.
- **FR-002**: Toda lista o sección que puede venir vacía MUST mostrar un
  mensaje que explique el vacío y, cuando la pantalla tiene una acción
  natural, el botón para hacerla.
- **FR-003**: Todo error de carga MUST mostrar un mensaje y un botón
  "Try again". El mensaje MUST distinguir al menos cuatro casos con textos comunes a
  toda la app: sin conexión, el servidor no respondió, el conductor no tiene
  permiso y demasiados intentos seguidos (429).
- **FR-004**: Los textos de error, vacío y carga MUST salir de un único lugar,
  para que la misma situación diga lo mismo en todas las pantallas.
- **FR-005**: Una pantalla con secciones que cargan por separado MUST mostrar
  el error en la sección que falló y mantener las demás. Si fallan todas,
  MUST mostrar un solo error.
- **FR-006**: Una recarga que falla con datos ya mostrados MUST conservar los
  datos y no reemplazarlos por un error de pantalla completa.
- **FR-007**: El estado "Pending sync" MUST verse igual en la orden, el POD y
  el incidente.
- **FR-008**: Ninguna pantalla MUST romper su layout con contenido tres veces
  más largo de lo esperado, en ninguno de los dos viewports.

**Accesibilidad**

- **FR-009**: Todo elemento tocable MUST tener un área táctil de al menos
  60×60px en los dos viewports.
- **FR-010**: Todo texto que el conductor necesita para decidir o actuar MUST
  medir al menos 16px. El texto más chico solo se permite en leyendas no
  esenciales que el design system ya admite.
- **FR-011**: Todo texto MUST tener un contraste de al menos 4.5:1 con su
  fondo (3:1 a partir de 24px); todo ícono que transmite información, al
  menos 3:1.
- **FR-012**: Todo control tocable MUST tener estado presionado y estado
  deshabilitado visibles, y foco visible en web.
- **FR-013**: Todo control MUST declarar su rol y una etiqueta; los cambios
  que el conductor no provocó MUST anunciarse al lector de pantalla.
- **FR-014**: Ningún estado MUST transmitirse solo con color.
- **FR-015**: El chequeo automático de accesibilidad MUST pasar sin hallazgos
  en cada pantalla y en cada estado nuevo de esta épica.
- **FR-016**: La app MUST respetar el tamaño de letra que el conductor eligió
  en Android hasta 130%; por encima de esa escala el texto deja de crecer.
  Toda pantalla MUST verse sin cortes ni scroll horizontal a 130% en los dos
  viewports.

**Contrato**

- **FR-017**: Todo pedido al back MUST pasar por el cliente generado del
  contrato. Las únicas excepciones permitidas son la subida a la URL
  prefirmada y la lectura de archivos locales en web.
- **FR-018**: Todo valor de un enum del contrato que la app muestra MUST tener
  una etiqueta; un valor desconocido MUST mostrarse con una etiqueta neutra
  sin cerrar la app.
- **FR-019**: Toda respuesta de error que el contrato documenta para un
  endpoint que la app usa MUST tener un mensaje en la pantalla que lo llama.
- **FR-020**: La auditoría MUST quedar escrita en el repo: cada endpoint, la
  pantalla que lo usa, los campos que lee, los enums que muestra y los
  errores que maneja.
- **FR-021**: Lo que la app necesita y el contrato no tiene MUST anotarse como
  hueco en `docs/plan-maestro.md`, sin inventar campos ni endpoints.

**Defectos conocidos**

- **FR-022**: La épica MUST resolver los defectos que los PRs de E1 a E6
  dejaron anotados fuera de su ticket y que caen en estas reglas: el selector
  de tipo de documento sin estado presionado y los skeletons de Profile,
  Fatigue y Notifications con etiqueta pero sin rol.
- **FR-023**: Fatigue MUST seguir el mockup 12 en el título (centrado), en
  las etiquetas de stats (en mayúsculas, como el mockup) y en "Next break in"
  en una sola línea en los dos viewports. No lleva flecha de volver: es una
  pestaña de la tab bar y no tiene a dónde volver.
- **FR-024**: La prueba de `tests/pod-confirm.spec.ts` que avisa que el POD no
  fue aceptado MUST pasar de forma estable con la suite completa, sin subir el
  límite de tiempo para esconder la lentitud ni marcarla como omitida.

### Key Entities

- **Estado de una vista de datos**: cargando, con datos, vacía, con error
  (sin conexión, servidor, sin permiso, demasiados intentos), recargando con datos, pendiente de
  sincronizar. Es el mismo conjunto en todas las pantallas.
- **Hallazgo de la auditoría**: un endpoint, la pantalla que lo usa, qué
  campos lee, qué enums muestra, qué errores maneja y, si corresponde, el
  hueco del contrato que encontró.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: El 100% de las pantallas con datos muestra los cuatro estados
  (cargando, vacía, error, con datos), cada uno con su captura en los dos
  viewports.
- **SC-002**: La misma situación de error se describe con el mismo texto en
  el 100% de las pantallas.
- **SC-003**: Cero elementos tocables bajo 60×60px y cero textos esenciales
  bajo 16px en las pantallas de la app, medidos en los dos viewports.
- **SC-004**: Cero hallazgos del chequeo automático de accesibilidad en todas
  las pantallas y estados.
- **SC-005**: El 100% de los endpoints que la app usa figura en la auditoría,
  y cada error que el contrato documenta para ellos tiene una prueba.
- **SC-006**: Un conductor sin señal que abre cualquier pantalla entiende en
  una mirada que el problema es la conexión y vuelve a intentar con un toque.
- **SC-007**: Con la letra del sistema a 130%, el 100% de las pantallas se ve
  sin cortes, superposiciones ni scroll horizontal en los dos viewports.

## Assumptions

- E7 no agrega pantallas, rutas ni funciones. Cambia estados, textos,
  tamaños, roles y manejo de errores de las pantallas que existen.
- Los mockups siguen siendo la referencia de las pantallas que lo tienen;
  E7 solo se aparta de un mockup cuando el mockup viola una regla de
  accesibilidad (por ejemplo un texto esencial de 12px), y el PR lo dice.
- La interfaz sigue en inglés. Los textos comunes de error y vacío son en
  inglés.
- Los seis huecos del contrato que ya figuran en `docs/plan-maestro.md`
  siguen abiertos: E7 no los resuelve, porque dependen del back.
- Las capturas de referencia (`tests/*-snapshots/`) van a cambiar en varias
  pantallas. Las acepta una persona desde el PR, como en las épicas
  anteriores.
- La medición de targets, tamaños de texto y contraste se hace en Expo web.
  Una pasada con TalkBack en un teléfono real queda fuera de las épicas, como
  la verificación en dispositivo de E3: la hace una persona con el dev build.
- Modo oscuro y orientación horizontal siguen fuera: el design system define
  solo modo claro y vertical.
