# Feature Specification: Incidentes

**Feature Branch**: `spec-123`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "E6 Incidentes, según docs/plan-maestro.md y docs/driver-incidents-mobile-requirement.md" (épica E6: reportar, mis reportes y detalle, sin mockup; el requerimiento completo está en `docs/driver-incidents-mobile-requirement.md`)

## Clarifications

### Session 2026-12-01

- Q: Si el conductor envía un reporte sin señal, ¿la app lo guarda en la cola y lo manda sola cuando vuelve la red? → A: Sí. Se encola en la cola offline de E2 con la evidencia en el teléfono, "My incidents" lo muestra con "Pending sync" y se manda solo. Si el back lo rechaza, vuelve a ser borrador.
- Q: ¿Desde dónde abre el conductor "Report incident" y "My incidents" cuando no tiene una orden en curso? → A: Botón "Report incident" en Home y fila "My incidents" en el perfil, más un acceso "Report incident" en la orden en curso. La tab bar de E1 no cambia.
- Q: ¿Cuántos archivos de evidencia (fotos o PDF) puede adjuntar el conductor en un solo reporte? → A: Hasta 10 (hasta 100 MB por reporte). Reemplazada en la revisión de la spec: hasta 5.
- Q: (revisión de la spec) ¿Cuántos archivos de evidencia por reporte? → A: Hasta 5 (hasta 50 MB por reporte), no 10.
- Q: (revisión de la spec) ¿Un reporte rechazado que vuelve a borrador se guarda para siempre? → A: No. Vence a los 15 días del rechazo. El plazo es un valor de configuración de la app (`EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS`, 15 por defecto), no un número fijo en el código. La fila "Not sent" muestra cuánto falta ("Deleted in N days"). Al vencer, el borrador y su evidencia se borran solos al abrir la app o al volver al frente, como el POD de E3.

## User Scenarios & Testing _(mandatory)_

Algo salió mal en la ruta (una avería, un portón cerrado, un pallet roto) y el
conductor se lo cuenta a la oficina desde donde pasó. Está parado al lado del
problema, quizás con una mano ocupada, con mala luz o bajo la lluvia. Por eso el
reporte es un solo formulario, sin pasos, con controles grandes, y la foto se
toma con un toque desde el mismo formulario.

Un incidente es un ticket, no una nota: tiene autor, estado y evidencia. El
conductor lo escribe una vez y nunca lo edita. Lo que cambia después es el
estado (`OPEN`, `IN_REVIEW`, `SOLVED`), y eso lo mueve solo la oficina desde el
panel web.

No hay mockup para estas tres pantallas. Siguen el lenguaje visual que la app ya
tiene (`design-system.md` y las pantallas de E2 a E5).

### User Story 1 - Reportar un incidente con red (Priority: P1)

El conductor abre "Report incident" y completa el formulario: un título con sus
palabras, el motivo de una lista de once, la descripción y, si quiere, la orden
y evidencia (fotos o un PDF). La orden viene elegida con la orden en curso si
hay una. Toca "Submit report", la app sube la evidencia, registra el reporte y
le confirma que la oficina lo recibió.

**Why this priority**: es la mitad que falta del módulo. El back y el panel ya
existen y esperan reportes que hoy nadie puede mandar.

**Independent Test**: con un back simulado, el conductor completa el
formulario con una foto y lo envía; la app pide una URL de subida, sube la foto
sin credenciales de la app, registra el reporte con la clave, el tipo y el
tamaño del archivo, y muestra la confirmación.

**Acceptance Scenarios**:

1. **Given** el conductor está en Home, con o sin orden en curso, **When** toca "Report incident", **Then** se abre el formulario; **Given** está en la orden en curso, **When** toca "Report incident", **Then** se abre el formulario con esa orden elegida.
2. **Given** el conductor abre "Report incident", **When** lo ve, **Then** ve los campos "Title", "Reason", "Description", "Order" y "Evidence", y el botón "Submit report".
3. **Given** hay una orden en curso, **When** abre el formulario, **Then** "Order" muestra esa orden elegida; **Given** no hay orden en curso, **Then** "Order" muestra "No order".
4. **Given** toca "Order", **When** se abre la lista, **Then** ve solo sus propias órdenes y la opción "No order".
5. **Given** toca "Reason", **When** se abre la lista, **Then** ve los once motivos con su nombre en inglés ("Vehicle breakdown", "Site access denied", ..., "Other") y elige uno.
6. **Given** elige "Other", **When** se actualiza el formulario, **Then** aparece el campo obligatorio "Other reason"; **Given** después cambia a otro motivo, **Then** el campo desaparece y su texto se borra.
7. **Given** un campo no cumple sus límites (título de 3 a 120 caracteres, descripción de 10 a 2000, "Other reason" de 3 a 120), **When** toca "Submit report", **Then** no se envía nada y ve el error junto al campo; los contadores muestran cuánto le queda.
8. **Given** toca "Take photo" en "Evidence", **When** saca la foto, **Then** la foto aparece como miniatura en el formulario; **Given** toca "Choose file", **Then** puede elegir una foto o un PDF del teléfono.
9. **Given** el archivo elegido no es JPEG, PNG, WebP o PDF, o pesa más de 10 MB, **When** lo elige, **Then** no se agrega y ve por qué.
10. **Given** ya adjuntó 5 archivos, **When** mira "Evidence", **Then** "Take photo" y "Choose file" están deshabilitados y dicen "Maximum 5 files".
11. **Given** hay evidencia en el formulario, **When** toca la X de una miniatura, **Then** ese archivo sale del formulario.
12. **Given** hay red y el formulario es válido, **When** toca "Submit report", **Then** el botón muestra que está enviando y no acepta un segundo toque; la app pide una URL por cada archivo, sube cada uno directo y registra el reporte con título, motivo, "Other reason" solo si el motivo es "Other", descripción, la orden si la eligió y la evidencia.
13. **Given** el back registró el reporte, **When** responde, **Then** el conductor ve "Report sent. The office has been notified" y llega al detalle del reporte nuevo, en estado "Open".
14. **Given** la URL de subida venció antes de usarse, **When** la app sube el archivo, **Then** pide otra y sigue, sin mostrar un error.
15. **Given** el envío falla por falta de red, un error del servidor o un límite de pedidos (429), **When** falla, **Then** no se descarta nada de lo cargado; con la historia 4, el reporte entra en la cola y se manda solo.
16. **Given** el back rechaza el reporte por un motivo que no se arregla reintentando (validación, orden que no es suya, orden inexistente), **When** responde, **Then** ve un mensaje que lo explica y el formulario conserva lo que cargó para que lo corrija.
17. **Given** el formulario tiene algo escrito, **When** el conductor lo cierra sin enviar, **Then** ve "Discard this report?"; si confirma, se descarta; si cancela, sigue en el formulario.

---

### User Story 2 - Ver mis reportes (Priority: P2)

El conductor abre "My incidents" y ve sus reportes del más nuevo al más viejo,
cada uno con el título, el motivo, la fecha en que lo hizo y el estado. La lista
carga más al bajar.

**Why this priority**: el conductor quiere saber si la oficina vio lo que
reportó. Sin la lista, un reporte enviado desaparece de su vista.

**Independent Test**: con un back simulado con 25 reportes, la lista muestra
los primeros 20 con título, motivo, fecha en Melbourne y estado, y al llegar al
final carga los 5 restantes.

**Acceptance Scenarios**:

1. **Given** el conductor está en el perfil, **When** toca "My incidents", **Then** se abre la lista.
2. **Given** el conductor tiene reportes, **When** abre "My incidents", **Then** ve cada uno con el título, el motivo, la fecha en hora de Melbourne y una etiqueta de estado ("Open", "In review", "Solved"), del más nuevo al más viejo.
3. **Given** tiene más reportes que los de la primera página, **When** llega al final de la lista, **Then** la app pide la siguiente página y la agrega abajo.
4. **Given** no tiene reportes, **When** abre la lista, **Then** ve un estado vacío que lo explica y un botón "Report incident".
5. **Given** la lista no carga, **When** falla el pedido, **Then** ve un error con "Try again".
6. **Given** un reporte viejo fue redactado por retención (sin título), **When** aparece en la lista, **Then** la fila muestra "Details cleared" en lugar del título, con el motivo, la fecha y el estado; la lista no se rompe.
7. **Given** el motivo es "Other" y hay "Other reason", **When** aparece en la lista, **Then** la fila muestra ese texto como motivo.
8. **Given** toca una fila, **When** se abre, **Then** llega al detalle de ese reporte.
9. **Given** tira la lista hacia abajo, **When** la suelta, **Then** la lista se recarga y muestra los estados nuevos.

---

### User Story 3 - Ver un reporte (Priority: P2)

El conductor abre uno de sus reportes y lo ve tal como lo hizo: título, motivo,
descripción, la orden si la tenía y la evidencia. Arriba ve en qué estado está y
desde cuándo. Todo es de solo lectura; no hay nada que aceptar ni editar.

**Why this priority**: cierra el ciclo del reporte. Comparte prioridad con la
lista porque se llega a él desde ella.

**Independent Test**: con un back simulado, el detalle de un reporte en
"In review" muestra los datos, la evidencia con miniaturas que se abren y la
fecha de revisión; uno redactado muestra el aviso de retención.

**Acceptance Scenarios**:

1. **Given** abre un reporte, **When** carga, **Then** ve el estado con su etiqueta, el título, el motivo (o "Other reason" si es "Other"), la descripción, el número de orden si tiene, la fecha de creación y, si existen, "Reviewed" y "Solved" con sus fechas en hora de Melbourne.
2. **Given** el reporte tiene fotos, **When** las ve, **Then** cada una aparece como miniatura y al tocarla se ve en grande.
3. **Given** el reporte tiene un PDF, **When** lo toca, **Then** el PDF se abre con el visor del teléfono.
4. **Given** el reporte fue redactado (`redactedAt` presente), **When** lo abre, **Then** ve "This report's details were cleared under the retention policy", junto al motivo, el estado y las fechas; no ve una tarjeta vacía.
5. **Given** el reporte no existe o no es suyo, **When** lo abre, **Then** ve un mensaje que lo dice y puede volver a la lista.
6. **Given** el detalle no carga, **When** falla el pedido, **Then** ve un error con "Try again".
7. **Given** ve el detalle, **When** busca cómo editarlo, borrarlo o cerrarlo, **Then** no hay ninguna acción de ese tipo.

---

### User Story 4 - Reportar sin red: el reporte queda pendiente y se envía solo (Priority: P2)

Una avería es justo el momento sin señal. El conductor completa el formulario
igual y toca "Submit report": el reporte entra en la cola offline de E2 con su
evidencia guardada en el teléfono. Cuando vuelve la red, la app sube los
archivos y lo registra sola.

**Why this priority**: la regla 3 del producto pide no perder lo que el
conductor carga por falta de señal. Va después de la historia 1 porque reutiliza
su envío dentro de la cola.

**Independent Test**: sin red simulada, "Submit report" encola el reporte,
"My incidents" lo muestra arriba con "Pending sync", y al volver la red la cola
sube la evidencia, lo registra y la marca desaparece.

**Acceptance Scenarios**:

1. **Given** no hay red, **When** toca "Submit report", **Then** el reporte entra en la cola con su evidencia en el teléfono y ve "Saved. It will send when you're back online".
2. **Given** hay red pero el envío falla por falta de red, un error del servidor o un límite de pedidos, **When** falla, **Then** el reporte entra en la cola igual y ve el mismo mensaje.
3. **Given** hay un reporte en la cola, **When** abre "My incidents", **Then** lo ve arriba con "Pending sync".
4. **Given** vuelve la red, **When** la cola lo manda, **Then** sube los archivos que falten, registra el reporte y, si sale bien, "Pending sync" desaparece, el reporte aparece con su estado del back y sus archivos se borran del teléfono.
5. **Given** un archivo ya se subió y falló el registro, **When** la cola reintenta, **Then** no lo vuelve a subir: usa la clave que ya tiene.
6. **Given** el reporte está en la cola, **When** la app se cierra o el teléfono se reinicia, **Then** al abrir la app el reporte y su evidencia siguen ahí y se mandan cuando vuelve la red.
7. **Given** el conductor cierra sesión con un reporte en la cola, **When** vuelve a entrar con la misma cuenta, **Then** el reporte sigue en la cola y se manda.

---

### User Story 5 - Corregir un reporte que el back rechazó (Priority: P3)

Un reporte encolado puede llegar al back y ser rechazado: la orden ya no es
del conductor, o un dato no pasa la validación. No se pierde: vuelve a ser un
borrador con todo lo que el conductor cargó, incluida la evidencia. Un aviso
se lo dice, y el reporte aparece en "My incidents" como "Not sent" hasta que
lo corrija y lo envíe, lo descarte o venza. Un borrador rechazado se guarda 15
días (un plazo configurable) y la fila dice cuánto falta.

**Why this priority**: es raro (la app valida antes de encolar), pero sin esto
un rechazo borraría en silencio un reporte que el conductor creyó enviado.
Depende de la historia 4, porque solo un reporte encolado puede volver
rechazado.

**Independent Test**: con un reporte en la cola y un back simulado que
responde 403, la cola lo saca, Home y "My incidents" muestran el aviso, la
lista lo muestra con "Not sent", y al tocarlo el formulario abre con todo
cargado.

**Acceptance Scenarios**:

1. **Given** el back rechaza el reporte encolado, **When** la cola lo manda, **Then** el reporte sale de la cola y vuelve a ser un borrador con todo lo que cargó, incluida la evidencia; el conductor ve en Home y arriba de "My incidents" un aviso que dice que no se aceptó, con el motivo del back, que puede corregirlo y enviarlo de nuevo, y que se borra en 15 días si no lo envía.
2. **Given** ve el aviso, **When** lo cierra, **Then** el aviso desaparece y el borrador y su evidencia siguen guardados.
3. **Given** ve el aviso, **When** toca "Open report", **Then** se abre el formulario con el borrador cargado.
4. **Given** hay un reporte que volvió de un rechazo, **When** el conductor abre "My incidents", **Then** lo ve arriba con "Not sent" y cuánto falta para que se borre ("Deleted in 12 days"; el último día, "Deleted today"); al tocarlo se abre el formulario con todo lo cargado y el motivo del rechazo.
5. **Given** el formulario abrió un borrador rechazado, **When** el conductor lo envía y sale bien o queda en la cola, **Then** el borrador y la fila "Not sent" desaparecen; **When** lo descarta con "Discard this report?", **Then** el borrador se borra con su evidencia.
6. **Given** hay un borrador rechazado, **When** la app se cierra o el conductor cierra sesión y vuelve a entrar con la misma cuenta, **Then** el borrador sigue ahí, con el mismo vencimiento.
7. **Given** pasaron 15 días desde el rechazo, **When** la app se abre o vuelve al frente, **Then** el borrador y su evidencia se borran solos, sin aviso, y la fila "Not sent" desaparece; **Given** el borrador está abierto en el formulario, **Then** no se borra hasta que el formulario se cierra.
8. **Given** el plazo configurado es otro (por ejemplo 30 días), **When** un reporte se rechaza, **Then** su borrador vence a los 30 días y la fila lo cuenta con ese plazo.
9. **Given** el reporte rechazado tenía orden, **When** la cola lo saca, **Then** ningún cambio de estado ni POD de esa orden sale de la cola por eso, y la orden no muestra el aviso del reporte.

---

### Edge Cases

- **El conductor cambia de "Other" a otro motivo.** El texto de "Other reason" se borra al cambiar. El back rechaza un `reasonOther` con cualquier otro motivo, así que la app nunca lo manda.
- **"Other reason" con solo espacios.** Cuenta como vacío: el formulario no se envía.
- **Título o descripción con espacios al inicio o al final.** Se recortan antes de validar y de enviar.
- **La orden en curso cambia mientras el formulario está abierto.** La orden elegida no cambia sola: queda la que el conductor ve.
- **La orden elegida fue reasignada o cancelada.** Si el back responde que la orden no es del conductor o no existe, el mensaje lo dice y el conductor puede elegir otra o "No order" sin perder el resto.
- **Archivos huérfanos.** La evidencia se sube recién al tocar "Submit report", no al adjuntarla, para que un archivo subido sin reporte sea raro.
- **Una subida falla a mitad de camino.** Los archivos que ya se subieron conservan su clave; el reintento sube solo los que faltan.
- **Sin permiso de cámara.** "Take photo" muestra primero una explicación y después el pedido del sistema; si está negado, explica cómo habilitarlo en los ajustes. "Choose file" sigue disponible.
- **Poco espacio en el teléfono.** Un reporte encolado puede ocupar hasta 50 MB. Si un archivo no se puede guardar, el conductor ve un mensaje claro y el reporte no se encola a medias; puede quitar archivos y reintentar.
- **Plazo configurado inválido.** Si el valor de configuración no es un número entero positivo (vacío, cero, negativo, texto), la app usa 15 días y lo registra en la consola; nunca borra un borrador antes de tiempo por un valor mal puesto.
- **El plazo cambia en una versión nueva.** El vencimiento se fija al rechazar: un borrador guardado con el plazo anterior conserva su fecha.
- **Doble toque en "Submit report".** El botón se deshabilita al primer toque; se registra un solo reporte.
- **Un reporte viejo sin orden, sin conductor o sin descripción.** Todos los campos que el back puede devolver vacíos se muestran sin romper la pantalla: sin orden, la fila "Order" no aparece.
- **Reporte con `legalHold`.** No se muestra nada especial: es un dato del panel.
- **La sesión vence durante el envío.** La app renueva la sesión como en el resto de la app; si no puede, el reporte queda en la cola (la cola trata el 401 como reintento) y se manda cuando el conductor vuelve a entrar.
- **Web (Playwright).** No hay cámara nativa: "Take photo" tiene un sustituto web que permite ver y revisar la pantalla.

## Requirements _(mandatory)_

### Functional Requirements

**Navegación**

- **FR-001**: Home MUST tener un botón "Report incident" visible haya o no una orden en curso, que abre el formulario. La orden en curso (pantalla de E2) MUST tener también "Report incident", que abre el formulario con esa orden elegida. La tab bar de E1 no cambia.
- **FR-002**: El perfil MUST tener una fila "My incidents" que abre la lista. El detalle de un reporte se abre desde su fila en la lista.

**Reportar**

- **FR-003**: El formulario MUST ser una sola pantalla, sin pasos, con los campos "Title" (obligatorio, 3 a 120 caracteres), "Reason" (obligatorio, uno de los once motivos), "Other reason" (solo con "Other", obligatorio entonces, 3 a 120 caracteres), "Description" (obligatoria, 10 a 2000 caracteres), "Order" (opcional) y "Evidence" (opcional). Los campos de texto se recortan antes de validar.
- **FR-004**: "Title" MUST invitar a escribir una frase concreta ("e.g. Gate locked at Braeside, nobody answering"), no una categoría.
- **FR-005**: "Reason" MUST ser una lista para elegir, nunca texto libre, con los once valores del contrato mostrados en inglés: Vehicle breakdown, Traffic accident, Load damage, Load discrepancy, Site access denied, Unsafe site conditions, Equipment failure, Theft or vandalism, Injury or medical, Weather or road, Other. Al back se manda el valor del contrato.
- **FR-006**: Al cambiar el motivo a uno distinto de "Other", la app MUST borrar "Other reason" y no mandarlo. Con un motivo distinto de "Other", el pedido nunca lleva `reasonOther`.
- **FR-007**: "Order" MUST ofrecer solo órdenes del conductor y "No order". Viene elegida la orden en curso si hay una; si no, "No order".
- **FR-008**: "Evidence" MUST permitir sacar una foto con la cámara ("Take photo") y elegir una foto o un PDF del teléfono ("Choose file"). Acepta JPEG, PNG, WebP y PDF de hasta 10 MB cada uno; lo demás se rechaza al elegirlo, con el motivo. Cada archivo se ve como miniatura (o ícono de PDF con su nombre) con una X para quitarlo.
- **FR-009**: El formulario MUST aceptar hasta 5 archivos de evidencia (`INCIDENT_MAX_EVIDENCE_FILES`, una constante con nombre). Muestra cuántos lleva ("3 of 5") y, al llegar al tope, "Take photo" y "Choose file" se deshabilitan y dicen "Maximum 5 files".
- **FR-010**: El permiso de cámara MUST pedirse en contexto, al tocar "Take photo", con una explicación previa. Si está negado, la app lo explica y ofrece abrir los ajustes.
- **FR-011**: "Submit report" MUST validar todo el formulario antes de enviar y marcar cada campo con error. Al primer toque válido se deshabilita y muestra que está enviando.
- **FR-012**: El envío MUST seguir el contrato en tres pasos: pedir una URL de subida por archivo (tipo y tamaño), subir los bytes directo a esa URL sin credenciales de la app, y registrar el reporte con título, motivo, `reasonOther` solo con "Other", descripción, la orden si hay y la evidencia (clave, tipo y tamaño de cada archivo). Nunca manda `driverId`. Si una URL venció, pide otra en vez de fallar.
- **FR-013**: La evidencia MUST subirse recién al tocar "Submit report", no al adjuntarla. Si una subida falla, los archivos ya subidos conservan su clave y el reintento sube solo los que faltan.
- **FR-014**: Con el reporte registrado, la app MUST mostrar "Report sent. The office has been notified" y llevar al detalle del reporte nuevo; la lista "My incidents" se actualiza.
- **FR-015**: Un 429 nunca MUST descartar lo cargado: se trata como "reintentar en un momento" y el reporte entra en la cola (FR-025). Un rechazo que no se arregla reintentando (400, 403, 404) MUST mostrar un mensaje que lo explique y conservar el formulario abierto para corregirlo.
- **FR-016**: Cerrar el formulario con algo cargado MUST preguntar "Discard this report?" antes de descartar.

**Mis reportes**

- **FR-017**: "My incidents" MUST mostrar solo los reportes del conductor, del más nuevo al más viejo, con título, motivo (o "Other reason"), fecha de creación en hora de Melbourne y etiqueta de estado ("Open", "In review", "Solved"). La app no manda `driverId` ni filtra reportes de otros: el back ya devuelve solo los suyos.
- **FR-018**: La lista MUST paginarse pidiendo siempre `page` y `limit` (20 por página) y cargar la página siguiente al llegar al final. Se recarga al tirar hacia abajo.
- **FR-019**: La lista MUST tener estado de carga, vacío (con "Report incident") y error (con "Try again").
- **FR-020**: Una fila MUST tolerar que el back devuelva vacíos el título, la descripción, "Other reason", la orden y el conductor. Sin título, la fila muestra "Details cleared".

**Detalle**

- **FR-021**: El detalle MUST mostrar estado, título, motivo (o "Other reason"), descripción, número de orden si existe, fecha de creación y, si existen, "Reviewed" (`reviewedAt`) y "Solved" (`solvedAt`), en hora de Melbourne. Es de solo lectura, sin acciones de editar, borrar, cerrar ni aceptar.
- **FR-022**: La evidencia MUST mostrarse en el detalle: las fotos como miniaturas que se abren en grande y los PDF como una fila que los abre en el visor del teléfono. Si un enlace de descarga venció, la app vuelve a pedir el reporte para obtener uno nuevo.
- **FR-023**: Un reporte redactado (`redactedAt` presente) MUST mostrar "This report's details were cleared under the retention policy" con el motivo, el estado y las fechas.
- **FR-024**: El detalle MUST tener estado de carga, error con "Try again" y "no encontrado" (404 o 403) con un botón para volver a la lista.

**Sin red**

- **FR-025**: Si no hay red, o el envío falla por falta de red, un error del servidor, un límite de pedidos o una sesión vencida, el reporte MUST entrar en la cola offline de E2 como un nuevo tipo de acción, sin crear otra cola. El conductor ve "Saved. It will send when you're back online".
- **FR-026**: La evidencia de un reporte encolado MUST vivir en una carpeta propia por reporte en el almacenamiento de la app; la cola guarda solo la referencia. Sobrevive al cierre de la app, al reinicio del teléfono y al logout. Cada clave subida se guarda en la acción encolada antes de seguir, para que un reintento no suba dos veces el mismo archivo. Si el registro sale bien, los archivos se borran del teléfono.
- **FR-027**: Mientras el reporte está en la cola, "My incidents" MUST mostrarlo arriba con su título, motivo, la hora del toque y "Pending sync". No se puede abrir su detalle del back hasta que se registra.
- **FR-028** (historia 5): Si el back rechaza un reporte encolado, MUST salir de la cola y volver a ser el borrador de reporte del conductor, con todos los campos y la evidencia, y un aviso que dice que no se aceptó. Cada reporte rechazado es un borrador aparte y aparece arriba en "My incidents" con "Not sent" y "Deleted in N days" (N redondeado hacia arriba en días; "Deleted in 1 day" y, con menos de un día, "Deleted today"); al tocarlo se abre el formulario con lo cargado. El borrador se borra al enviarlo, al descartarlo o al vencer.
- **FR-028a** (historia 5): El borrador rechazado MUST vencer a los N días del rechazo, con N leído de la configuración de la app (`EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS`), 15 por defecto (`INCIDENT_DRAFT_RETENTION_DAYS_DEFAULT`). Un valor que no es un entero positivo usa el defecto y se registra en la consola. El vencimiento se calcula y se guarda al rechazar. Al abrir la app y al volver al frente, la app borra los borradores vencidos con su evidencia, salvo el que está abierto en el formulario, que se borra en la siguiente pasada después de cerrarlo.

**Web y nativo**

- **FR-029**: La pantalla con cámara MUST tener un sustituto en Expo web para Playwright y el revisor de UI, y un flujo en `.maestro/` para el emulador.

### Key Entities

- **Borrador de reporte**: lo que el conductor carga antes de enviar: título, motivo, "Other reason", descripción, orden elegida y la lista de archivos de evidencia (ruta en el teléfono, tipo, tamaño y, si ya se subió, su clave).
- **Evidencia**: un archivo (foto o PDF) de hasta 10 MB. Antes de enviar vive en el teléfono; después, en el almacenamiento del back con su clave y un enlace de descarga temporal.
- **Reporte encolado**: una acción de la cola offline de E2 con su propio tipo. Lleva el borrador, las referencias a los archivos, la hora del toque y, a medida que se suben, las claves de los archivos.
- **Incidente**: el reporte registrado en el back: motivo, estado, evidencia, fechas de creación, revisión y cierre, y los datos personales (título, descripción, "Other reason", conductor, orden) que pueden volver vacíos si el reporte fue redactado.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Un conductor completa y envía un reporte con una foto en menos de 2 minutos desde que abre "Report incident", con una sola mano.
- **SC-002**: Ningún reporte se pierde por un error temporal (sin red, límite de pedidos, error del servidor): el conductor conserva lo cargado o el reporte se envía solo.
- **SC-003**: Ningún reporte se registra dos veces por un doble toque o un reintento.
- **SC-004**: Ningún reporte se rechaza por un "Other reason" que quedó de un motivo anterior.
- **SC-005**: La lista y el detalle abren sin errores con reportes redactados o sin orden.
- **SC-006**: Cada control táctil mide al menos 60 px y todo el texto, al menos 16 pt.
- **SC-007**: Ningún borrador rechazado se borra antes de su plazo configurado, y ninguno sigue en el teléfono después de la primera vez que la app se abre o vuelve al frente pasado ese plazo (salvo el que está abierto en el formulario).

## Assumptions

- **El contrato manda.** Se usan `POST /incidents/upload-url`, `POST /incidents`, `GET /incidents` y `GET /incidents/{id}`. `PATCH /incidents/{id}/status` y `/legal-hold` son del panel y no se usan.
- **Sin hora del evento.** El back toma `createdAt` como la hora del incidente. La app no agrega un campo de fecha ni la escribe en la descripción.
- **Las órdenes del selector** son las que la app ya trae del conductor (las de hoy de E2). Reportar sobre una orden de otro día se hace con "No order" y la referencia en la descripción.
- **El selector de archivos** es el mismo de los documentos de compliance (E5): cámara del sistema y selector de archivos del teléfono. Las fotos se guardan como JPEG por debajo de 10 MB.
- **El plazo es configuración de build.** `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS` se fija al construir la app (por perfil en `eas.json` o en el entorno); cambiarlo pide un build o una actualización nueva. No es un dato del back ni un ajuste que vea el conductor.
- **Reutiliza lo de E2, E3 y E5**: el helper de subidas de `src/uploads/`, la cola offline de `src/offline/` con su `patch` y el patrón de carpeta por envío de E3.
- **Notificaciones del estado.** El contrato no avisa al conductor cuando la oficina cambia el estado; lo ve al abrir la lista o el detalle. Si el back agrega notificaciones in-app de incidentes, E5 ya las muestra.
- **Fuera de alcance**: notas de desempeño y advertencias, editar o borrar un reporte, chat en un incidente, filtros de la lista por estado o motivo.
