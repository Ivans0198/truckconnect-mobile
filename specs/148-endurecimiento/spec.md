# Feature Specification: Endurecimiento

**Feature Branch**: `spec-148`

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description: "E7 Endurecimiento, según docs/plan-maestro.md" (épica E7: estados loading, empty y error parejos en todas las pantallas, auditoría del consumo contra `docs/openapi.json` y accesibilidad: contraste, targets de al menos 60px y texto de al menos 16pt)

## Clarifications

### Session 2026-12-03

- Q: ¿La app respeta el tamaño de letra que el conductor eligió en los ajustes de Android, y hasta qué escala? → A: Lo respeta hasta 130%; por encima deja de crecer. Las pantallas se prueban a esa escala en los dos viewports.
- Q: ¿E7 también corrige los defectos anotados en PRs anteriores que no son de estados, accesibilidad ni contrato? → A: Sí, los dos. Fatigue sigue el mockup 12 (título centrado, etiquetas en mayúsculas, "Next break in" en una línea) salvo la flecha de volver, porque es una pestaña. La prueba e2e lenta de `tests/pod-confirm.spec.ts` se estabiliza.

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

### User Story 1 - Cada pantalla avisa igual cuando carga, está vacía o falla (Priority: P1)

El conductor abre cualquier pantalla con datos y siempre ve lo mismo mientras
carga: un skeleton con la forma de lo que viene, nunca una pantalla en blanco
ni un spinner suelto. Si no hay nada que mostrar, la pantalla lo dice con una
frase útil y, cuando existe, la acción que sigue. Si algo falla, la pantalla
dice qué pasó con las mismas palabras que el resto de la app, distingue "no
hay señal" de "TruckConnect no respondió", y ofrece "Try again". Nunca se cierra
la app por un error de red.

**Why this priority**: es la mitad de la épica y la que el conductor más
nota. Una pantalla que falla en un sótano sin señal es el caso de todos los
días, no la excepción.

**Independent Test**: con el back simulado, se fuerza en cada pantalla con
datos la carga lenta, la respuesta vacía, la falta de red y el error del
servidor, y se comprueba que cada caso muestra el estado que le corresponde,
con el texto común y un "Try again" que vuelve a pedir.

**Acceptance Scenarios**:

1. **Given** una pantalla con datos y una respuesta que tarda, **When** el
   conductor la abre, **Then** ve un skeleton con la forma del contenido, y
   el lector de pantalla anuncia que se está cargando.
2. **Given** una pantalla con datos y una respuesta vacía, **When** termina
   de cargar, **Then** ve un mensaje que explica por qué no hay nada y, si la
   pantalla tiene una acción natural (por ejemplo "Report incident" en My
   incidents), el botón para hacerla.
3. **Given** el teléfono sin red, **When** una pantalla no puede cargar,
   **Then** el mensaje dice que no hay conexión, con el mismo texto en todas
   las pantallas, y ofrece "Try again".
4. **Given** el back responde con un error de servidor, **When** una
   pantalla no puede cargar, **Then** el mensaje dice que TruckConnect no
   respondió, no le pide al conductor revisar su señal, y ofrece "Try again".
5. **Given** cualquiera de los dos errores, **When** el conductor toca
   "Try again" y la respuesta llega bien, **Then** la pantalla muestra los datos
   sin que tenga que salir y volver a entrar.
6. **Given** una pantalla con varias secciones que cargan por separado (por
   ejemplo Fatigue con el ring, los eventos de hoy y la semana), **When**
   falla solo una, **Then** solo esa sección muestra su error y su "Try again";
   las demás siguen mostrando sus datos.
7. **Given** una pantalla con datos ya cargados, **When** una recarga en
   segundo plano falla, **Then** el conductor sigue viendo los datos que
   tenía y no un error a pantalla completa.
8. **Given** contenido real de largo extremo (una dirección, un nombre o una
   descripción tres veces más larga de lo esperado), **When** se muestra,
   **Then** nada se superpone, nada sale de su contenedor y no aparece
   scroll horizontal.
9. **Given** una acción que el conductor hizo sin red y que espera en la cola,
   **When** mira la pantalla donde vive (la orden, el POD, el incidente),
   **Then** ve "Pending sync" con el mismo aspecto en todas.

---

### User Story 2 - Un conductor con guantes y al sol puede usar cada pantalla (Priority: P1)

El conductor toca cada botón, fila, pestaña y opción de la app sin errar, con
guantes o con el camión en movimiento, porque todo lo que se toca mide al
menos 60×60px. Lee todo lo que necesita para decidir algo a 16px o más, con
contraste suficiente para el sol directo. Cada control que toca responde con
un estado "presionado" visible. Un estado nunca se distingue solo por el
color. Con el lector de pantalla, cada control dice qué es y qué hace, y lo
que cambia sin que el conductor lo toque se anuncia.

**Why this priority**: es la regla 2 de `docs/CLAUDE_MOBILE.md`, la que
define el producto. Las pantallas la cumplen en su mayoría, pero cada una la
verificó por su cuenta y quedaron huecos conocidos.

**Independent Test**: en los dos viewports (393×852 y 360×800) se recorre
cada pantalla con su chequeo automático de accesibilidad y una medición de
targets y tamaños de texto; cualquier control bajo 60px o texto esencial bajo
16px hace fallar la prueba.

**Acceptance Scenarios**:

1. **Given** cualquier pantalla en cualquiera de los dos viewports, **When**
   se miden sus elementos tocables, **Then** ninguno mide menos de 60×60px
   de área táctil.
2. **Given** cualquier pantalla, **When** se mide el texto que el conductor
   necesita para decidir o actuar (instrucciones, estados, acciones, montos,
   horas), **Then** ninguno está por debajo de 16px.
3. **Given** cualquier texto sobre su fondo, **When** se mide el contraste,
   **Then** es de al menos 4.5:1 (3:1 si mide 24px o más); los íconos que
   transmiten información, de al menos 3:1.
4. **Given** cualquier control tocable (incluido el selector de tipo de
   documento), **When** el conductor lo presiona, **Then** ve un estado
   presionado; deshabilitado se ve distinto de habilitado.
5. **Given** un skeleton, un aviso de cola o un cambio de estado que el
   conductor no provocó, **When** aparece, **Then** el lector de pantalla
   lo anuncia con su rol y su texto, sin hallazgos del chequeo automático.
6. **Given** un estado de orden, de documento, de fatiga o de incidente,
   **When** se muestra, **Then** lleva un texto o un ícono además del color.
7. **Given** el chequeo automático de accesibilidad, **When** corre sobre
   cada pantalla y cada estado nuevo de la User Story 1, **Then** no reporta
   ningún hallazgo.
8. **Given** el tamaño de letra de Android en 130% o más, **When** el
   conductor abre cualquier pantalla, **Then** el texto crece hasta 130% y no
   más, y en los dos viewports nada se corta, se superpone ni genera scroll
   horizontal.

---

### User Story 3 - Lo que la app pide y lo que espera coincide con el contrato (Priority: P2)

La oficina cambia algo en el back y la app no se rompe en silencio. Todo lo
que la app pide pasa por el cliente generado del contrato; cada campo que
lee existe en `docs/openapi.json`; cada valor de un enum que el contrato
declara tiene qué mostrar; y cada respuesta de error que el contrato
documenta para un endpoint (400, 401, 403, 404 y 429) tiene un
mensaje claro en la pantalla que lo llama. El resultado de la auditoría
queda escrito en el repo, endpoint por endpoint.

**Why this priority**: hoy no hay un fallo visible, y la búsqueda rápida no
encontró tipos de API escritos a mano ni pedidos al back por fuera del
cliente. Pero nadie verificó de punta a punta los enums y los errores, y es
lo que más rompe cuando el back evoluciona.

**Independent Test**: un documento de auditoría lista cada endpoint que la app
usa, con su pantalla, los campos que lee, los enums que muestra y los errores
que maneja; las pruebas simulan cada error documentado y cada valor de cada
enum y comprueban el mensaje o la etiqueta.

**Acceptance Scenarios**:

1. **Given** el código de la app, **When** se busca cualquier pedido al back,
   **Then** todos pasan por el cliente generado; las únicas excepciones son
   la subida directa a la URL prefirmada y la lectura de archivos locales en
   web, y quedan nombradas en la auditoría.
2. **Given** cada enum del contrato que la app muestra (estado de orden, de
   documento, de incidente, tipo de notificación, motivos), **When** el back
   manda cualquiera de sus valores, **Then** la pantalla muestra una etiqueta
   para él, nunca un vacío ni el código en crudo.
3. **Given** un valor que el contrato no declara (el back agregó uno nuevo),
   **When** llega, **Then** la pantalla muestra una etiqueta neutra y sigue
   funcionando, sin cerrarse.
4. **Given** cada respuesta de error que el contrato documenta para un
   endpoint que la app usa, **When** el back la devuelve, **Then** la
   pantalla que lo llamó muestra un mensaje que dice qué hacer, con el texto
   común de la User Story 1 cuando aplica.
5. **Given** un 401 en cualquier pantalla después del refresh fallido,
   **When** ocurre, **Then** la app vuelve a Sign in como ya lo hace E1, y no
   muestra además un error de la pantalla.
6. **Given** la auditoría, **When** encuentra algo que la app necesita y el
   contrato no tiene, **Then** no lo inventa: lo anota como hueco del
   contrato en `docs/plan-maestro.md`, junto a los seis que ya existen.

---

### User Story 4 - Las pantallas sin mockup se ven como las que sí lo tienen (Priority: P3)

Notifications, Report incident, My incidents y el detalle de un incidente no
tienen mockup. El conductor no debería notar cuáles lo tenían: usan los mismos
tokens, el mismo radio, el mismo ritmo de espacios, una sola acción principal
por pantalla y la misma jerarquía que Home o Docs.

**Why this priority**: la revisión visual de E6 aprobó estas pantallas una
por una; esta historia las mira juntas contra las preguntas de
`design-system.md`. Importa, pero no bloquea a nadie.

**Independent Test**: el revisor visual pasa las nueve preguntas heurísticas
de `design-system.md` sobre cada una de las cuatro pantallas en los dos
viewports y en cada estado, y las capturas nuevas muestran cada estado.

**Acceptance Scenarios**:

1. **Given** cada pantalla sin mockup, **When** se revisa con las preguntas
   heurísticas de `design-system.md`, **Then** las nueve se responden que sí.
2. **Given** cada pantalla sin mockup, **When** se compara con Home y Docs,
   **Then** los espacios salen de la escala, el radio es el de las tarjetas y
   hay una sola acción principal visible sin scroll.

---

### User Story 5 - Fatigue se ve como su mockup (Priority: P3)

El conductor abre Fatigue y ve la pantalla del mockup 12: el título centrado,
las etiquetas de los stats en mayúsculas y "Next break in" en una línea, sin
que la etiqueta salte a dos renglones en un teléfono chico. Es el último
desvío visual que E4 dejó anotado.

**Why this priority**: no cambia lo que el conductor puede hacer; corrige lo
que se ve distinto del resto de la app.

**Independent Test**: las capturas de Fatigue en los dos viewports muestran
el título centrado, las etiquetas en mayúsculas y "Next break in" en una
línea.

**Acceptance Scenarios**:

1. **Given** Fatigue con datos, **When** el conductor la abre en 360×800,
   **Then** "Next break in" ocupa una sola línea y las tres etiquetas de los
   stats van en mayúsculas.
2. **Given** Fatigue, **When** se compara con el mockup 12, **Then** el título
   está centrado y no hay flecha de volver, porque Fatigue es una pestaña.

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
