# Feature Specification: POD (prueba de entrega)

**Feature Branch**: `spec-104`

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: "E3 POD, según docs/plan-maestro.md" (épica E3: "POD paso 1: foto", "POD paso 2: firma" y "POD paso 3: confirmar + upload" de `docs/PROMPT_MOBILE.md`, mockups `15_driver_pod_photo`, `04_driver_pod_capture` y `16_driver_pod_confirm`)

## Clarifications

### Session 2026-11-30

- Q: El mockup del paso 1 tiene un botón de galería. ¿El conductor puede elegir una foto que ya estaba en el teléfono? → A: No. La foto del POD sale solo de la cámara en ese momento; el botón de galería no se muestra.
- Q: Si el conductor sale del flujo antes de enviar, ¿qué pasa con lo que ya cargó? → A: La X pregunta "Discard this delivery?" y, si confirma, se borra. Si la app se cierra o queda en segundo plano, el borrador se guarda y al volver a "Complete delivery" retoma en el paso donde estaba.
- Q: ¿Qué hace la app con la distancia entre el teléfono y la dirección de entrega (fila "Location verified" del mockup)? → A: Solo informa. A 200 m o menos dice "Location verified · Within <n> m" en verde; más lejos, "<n> km from the delivery address" en ámbar, sin bloquear. Sin permiso o sin posición, la fila no se muestra.
- Q: (revisión de la spec) Si el back rechaza un POD encolado, ¿qué pasa con la evidencia? → A: No se borra. El POD vuelve a ser el borrador de la orden, con foto, firma, nombre, rol y notas. Si la orden sigue en AT_DELIVERY, el conductor reintenta desde el paso 3. Si ya no lo está (cancelada o reasignada), el aviso lo dice y el borrador se guarda 7 días antes de borrarse solo.

## User Scenarios & Testing _(mandatory)_

El POD empieza donde termina E2: la orden está en AT_DELIVERY y el botón
"Complete delivery" de la orden activa abre el flujo. Hoy ese destino es una
pantalla provisoria que dice que el POD llega en una próxima versión; esta
épica la reemplaza. El flujo tiene tres pasos con un indicador arriba (Photo,
Signature, Confirm), el rótulo "Complete Delivery" y el número de orden.

### User Story 1 - Fotografiar la carga entregada (Priority: P1)

En el paso 1 el conductor ve la cámara a pantalla completa con unas esquinas
que marcan el encuadre, la indicación "Capture the unloaded cargo" y "Frame all
pallets in the photo", el aviso "Photo will be timestamped and geotagged
automatically" y un disparador grande. Toma la foto, la revisa y elige "Retake"
o "Use photo". Con "Use photo" pasa al paso 2.

**Why this priority**: la foto es la mitad de la prueba de entrega y la primera
pantalla del flujo. Sin ella "Complete delivery" no lleva a ninguna parte útil.

**Independent Test**: con una orden en AT_DELIVERY, "Complete delivery" abre la
cámara; al capturar se ve la vista previa con "Retake" y "Use photo", y "Use
photo" avanza al paso 2 con la foto guardada en el teléfono.

**Acceptance Scenarios**:

1. **Given** la orden está en AT_DELIVERY, **When** el conductor toca "Complete delivery", **Then** ve el paso 1 con "Complete Delivery", el número de orden, el indicador con "Photo" activo, el encuadre, las indicaciones y el disparador.
2. **Given** la app nunca pidió la cámara, **When** abre el paso 1, **Then** ve primero una explicación de para qué se usa la cámara y recién después el pedido de permiso del sistema.
3. **Given** el conductor negó la cámara, **When** abre el paso 1, **Then** ve un mensaje que explica que sin cámara no puede completar la entrega y un botón que abre los ajustes del teléfono; no ve una pantalla negra.
4. **Given** está en el paso 1, **When** toca el disparador, **Then** ve la foto tomada con "Retake" y "Use photo".
5. **Given** ve la vista previa, **When** toca "Retake", **Then** la foto se descarta y vuelve a la cámara.
6. **Given** ve la vista previa, **When** toca "Use photo", **Then** la foto queda guardada en el teléfono con su hora de captura y pasa al paso 2.
7. **Given** está en el paso 1, **When** toca el botón de flash, **Then** el flash cambia entre apagado y encendido y el botón lo muestra.
8. **Given** está en cualquier paso del flujo, **When** toca la X, **Then** ve "Discard this delivery?"; si confirma, la foto, la firma y los datos se borran y vuelve a la orden activa, que sigue en AT_DELIVERY; si cancela, se queda donde estaba.
9. **Given** el conductor ya tomó la foto (y quizás cargó la firma), **When** la app se cierra o queda en segundo plano y después vuelve a tocar "Complete delivery", **Then** retoma en el paso donde estaba, con la foto, la firma, el nombre, el rol y las notas que ya tenía.

---

### User Story 2 - Capturar la firma del receptor (Priority: P1)

En el paso 2 el conductor ve arriba la foto que tomó ("Photo captured", con la
hora y el suburbio de entrega, y "Retake"). Debajo, "Customer signature" con un
recuadro donde firma el receptor, el botón "Clear", el campo obligatorio
"Receiver's name" y el opcional "Role or title (optional)". El pie dice el número
de orden, los pallets y lo que cobra el conductor ("Order TC-2026-00342 · 6
pallets · $336.00 to payout"). El botón "Complete delivery" pasa al paso 3.

**Why this priority**: sin firma no hay POD; el contrato la exige junto con el
nombre de quien firma.

**Independent Test**: con una foto ya capturada, el paso 2 no deja avanzar con
la firma vacía o sin nombre, "Clear" borra el trazo y "Retake" vuelve a la
cámara; con firma y nombre válidos avanza al paso 3.

**Acceptance Scenarios**:

1. **Given** el conductor llegó al paso 2, **When** lo ve, **Then** el indicador marca "Photo" hecho y "Signature" activo, y arriba ve la foto con "Photo captured", la hora de captura y el suburbio de entrega ("10:46 AM · Mulgrave VIC").
2. **Given** el receptor firma en el recuadro, **When** el conductor toca "Clear", **Then** el trazo se borra.
3. **Given** el recuadro está vacío, **When** toca "Complete delivery", **Then** no avanza y ve "Ask the receiver to sign" junto al recuadro.
4. **Given** el nombre tiene menos de 2 caracteres o está vacío, **When** toca "Complete delivery", **Then** no avanza y ve un error en el campo; el nombre acepta hasta 120 caracteres y el rol hasta 100.
5. **Given** hay firma y nombre válidos, **When** toca "Complete delivery", **Then** la firma queda guardada en el teléfono con su hora y pasa al paso 3.
6. **Given** está en el paso 2, **When** toca "Retake", **Then** vuelve a la cámara del paso 1; la firma y los campos que ya cargó se conservan.
7. **Given** el teléfono tiene posición y está a 200 m o menos de la dirección de entrega, **When** el conductor ve el paso 2, **Then** ve en verde "Location verified" con la dirección de entrega y "Within <n> m"; **Given** está más lejos, **Then** ve en ámbar "<n> km from the delivery address" y puede avanzar igual; **Given** no hay permiso de ubicación o no hay posición, **Then** la fila no se muestra.
8. **Given** el teclado está abierto sobre los campos, **When** el conductor escribe, **Then** el campo activo y el botón "Complete delivery" siguen visibles.

---

### User Story 3 - Revisar y confirmar la entrega con red (Priority: P1)

En el paso 3 el conductor ve "Review & confirm" y una tarjeta verde "Delivered
to <suburbio>" con el destino, y debajo la hora de llegada, la de descarga, quién
firmó y con qué rol, y los pallets. Después, "Proof of delivery" con las
miniaturas de la foto y la firma, el campo opcional "Delivery notes", la tarjeta
"Earnings for this order" y el botón "Submit & Mark Delivered". Al tocarlo, la
app sube la foto y la firma y registra el POD; la orden pasa a DELIVERED, el
conductor ve que la entrega quedó registrada y vuelve a Home.

**Why this priority**: es el paso que cierra la orden y le paga al conductor.
Con las historias 1 y 2 sin esta, nada llega al back.

**Independent Test**: con un back simulado, "Submit & Mark Delivered" pide una
URL para la foto y otra para la firma, sube los dos archivos, registra el POD
con las claves, el nombre, el rol, las notas y la ubicación, y lleva a Home con
la orden en "Delivered".

**Acceptance Scenarios**:

1. **Given** el conductor llegó al paso 3, **When** lo ve, **Then** el indicador marca "Photo ✓" y "Signature ✓", y la tarjeta muestra "Delivered to <suburbio de entrega>", la dirección de entrega, "Arrived" con la hora en que la orden llegó a AT_DELIVERY, "Unloaded" con la hora de la foto y los minutos entre las dos, "Signed by", "Role" (si lo cargó) y "Pallets delivered" con los pallets de la orden.
2. **Given** ve el paso 3, **When** mira "Proof of delivery", **Then** ve la miniatura de la foto con su hora y suburbio, y la de la firma con el nombre y la hora de firma; al tocar la foto la ve en grande.
3. **Given** ve el paso 3, **When** mira "Earnings for this order", **Then** ve lo que cobra el conductor por la orden en AUD ("$336.00").
4. **Given** escribe notas, **When** pasa los 1000 caracteres, **Then** no puede escribir más y ve el contador.
5. **Given** está en el paso 3, **When** toca "← Edit signature", **Then** vuelve al paso 2 con la firma, el nombre y el rol cargados.
6. **Given** hay red, **When** toca "Submit & Mark Delivered", **Then** el botón muestra que está enviando y no acepta un segundo toque; la app sube la foto y la firma (pidiendo una URL para cada una), registra el POD con las dos claves, el nombre, el rol, las notas y la ubicación del teléfono si la tiene, y al responder el back la orden queda DELIVERED.
7. **Given** el POD se registró, **When** el back responde, **Then** el conductor ve la confirmación "Delivery complete" y vuelve a Home, donde la orden figura "Delivered" y deja de ser la orden en curso; el seguimiento GPS de la orden se detiene.
8. **Given** el back rechaza el POD por un motivo que no se arregla reintentando (la orden ya no está en AT_DELIVERY, fue cancelada o no es del conductor), **When** responde, **Then** el conductor ve un mensaje que lo explica y la app no reintenta ese envío.
9. **Given** la URL de subida venció antes de usarse, **When** la app sube el archivo, **Then** pide otra y sigue, sin mostrar un error.

---

### User Story 4 - Entregar sin red: el POD queda pendiente y se sincroniza (Priority: P2)

En un dock o un sótano sin señal, el conductor completa los tres pasos igual.
Al tocar "Submit & Mark Delivered" el POD entra en la cola offline con la foto y
la firma guardadas en el teléfono. La orden se ve como entregada con la marca
"Pending sync", el conductor vuelve a Home y sigue su día. Cuando vuelve la red,
la app sube los archivos y registra el POD sola.

**Why this priority**: la regla 3 del producto ("Nunca perder un POD por falta
de señal"). Va después de la 3 porque reutiliza su envío dentro de la cola de E2.

**Independent Test**: sin red simulada, "Submit & Mark Delivered" encola el POD,
Home muestra la orden entregada con "Pending sync", y al volver la red la cola
sube los dos archivos, registra el POD y la marca desaparece.

**Acceptance Scenarios**:

1. **Given** no hay red, **When** el conductor toca "Submit & Mark Delivered", **Then** el POD entra en la cola con la foto y la firma en el teléfono, ve "Saved. It will sync when you're back online" y vuelve a Home.
2. **Given** hay red pero la subida o el registro fallan por falta de red, un error del servidor o un límite de pedidos, **When** falla, **Then** el POD entra en la cola igual y el conductor ve el mismo mensaje que sin red.
3. **Given** hay un POD en la cola, **When** el conductor mira Home o la orden, **Then** la orden figura "Delivered" con la marca "Pending sync" y ya no es la orden en curso; el seguimiento GPS de esa orden se detiene.
4. **Given** el cambio a AT_DELIVERY de esa orden también está en la cola, **When** vuelve la red, **Then** primero se manda ese cambio y después el POD.
5. **Given** vuelve la red, **When** la cola manda el POD, **Then** sube los archivos que falten, registra el POD y, si sale bien, la marca "Pending sync" desaparece y los archivos se borran del teléfono.
6. **Given** el POD estaba en la cola, **When** la app se cierra o el teléfono se reinicia antes de que vuelva la red, **Then** al abrir la app el POD y sus archivos siguen ahí y se mandan cuando vuelve la red.
7. **Given** la foto ya se subió y falló el registro, **When** la cola reintenta, **Then** no vuelve a subir la foto: usa la clave que ya tiene.
8. **Given** el back rechaza el POD encolado y la orden sigue en AT_DELIVERY, **When** la cola lo manda, **Then** el POD sale de la cola y vuelve a ser el borrador de la orden en el paso 3, con foto, firma, nombre, rol y notas; el conductor ve un aviso con el número de orden que dice que el POD no se aceptó y que puede enviarlo de nuevo; la orden vuelve a figurar en AT_DELIVERY y "Complete delivery" abre el paso 3.
9. **Given** el back rechaza el POD encolado y la orden ya no está en AT_DELIVERY (la oficina la canceló o la reasignó mientras estaba sin red), **When** la cola lo manda, **Then** el POD sale de la cola y vuelve a ser el borrador de la orden; el aviso dice qué pasó con la orden y que la foto y la firma se guardan en el teléfono 7 días; cerrar el aviso no borra nada.
10. **Given** un borrador que volvió de un rechazo con la orden fuera de AT_DELIVERY, **When** pasan 7 días desde el rechazo y la app se abre o vuelve al frente, **Then** el borrador y sus archivos se borran solos; **Given** antes de eso la orden vuelve a AT_DELIVERY, **When** el conductor toca "Complete delivery", **Then** retoma en el paso 3 y el borrador deja de tener vencimiento.
11. **Given** el conductor cierra sesión con un POD en la cola, **When** vuelve a entrar con la misma cuenta, **Then** el POD sigue en la cola y se manda.

---

### Edge Cases

- **La orden no está en AT_DELIVERY.** Si alguien abre la ruta del POD con la orden en otro estado (ya entregada, cancelada, todavía en tránsito), la app no muestra la cámara: dice en qué estado está la orden y ofrece volver.
- **La orden se cancela durante el flujo.** Si al enviar el back responde que la orden ya no admite POD, se aplica el escenario 8 de la historia 3: el borrador queda y, como la orden ya no está en AT_DELIVERY, vence a los 7 días igual que en la historia 4. Con el POD en la cola, los escenarios 8 a 10 de la historia 4.
- **Un cambio anterior de la orden se rechaza.** Si la cola descarta el POD porque el back rechazó un cambio de estado anterior de la misma orden (regla de E2), el POD vuelve a ser el borrador con el mismo trato que un POD rechazado: sin vencimiento si la orden sigue en AT_DELIVERY y con 7 días si no.
- **Ya hay un borrador de la orden.** No pasa en el uso normal: mientras el POD está en la cola, la orden figura entregada y el flujo no se abre. Si pasara, el POD rechazado reemplaza al borrador, porque es lo que el receptor firmó.
- **Doble toque en "Submit & Mark Delivered".** Un solo POD por orden: el botón se deshabilita al primer toque y la cola nunca tiene dos POD de la misma orden.
- **Sin permiso de ubicación.** El POD se manda sin ubicación; el contrato la acepta opcional. No se bloquea la entrega.
- **Foto demasiado grande.** El contrato acepta hasta 10 MB por archivo. La foto se guarda con un tamaño y una calidad que quedan por debajo de ese límite.
- **Poco espacio en el teléfono.** Si la foto o la firma no se pueden guardar, el conductor ve un mensaje claro y puede reintentar; no avanza con un archivo a medio escribir.
- **La sesión vence durante el envío.** Con red, la app renueva la sesión como en el resto de la app; si no puede, el POD queda en la cola (la cola trata el 401 como reintento) y se manda cuando el conductor vuelve a entrar.
- **Web (Playwright).** No hay cámara ni firma nativas: cada paso tiene un sustituto web que permite ver y revisar la pantalla.

## Requirements _(mandatory)_

### Functional Requirements

**Entrada y navegación**

- **FR-001**: "Complete delivery" de la orden activa (E2) MUST abrir el paso 1 del POD. La pantalla provisoria de E2 desaparece.
- **FR-002**: El flujo MUST tener tres pasos en orden (Photo, Signature, Confirm), con un indicador que marca el paso actual y los terminados, el rótulo "Complete Delivery" y el número de orden.
- **FR-003**: El flujo MUST abrirse solo con la orden en AT_DELIVERY, contando los cambios pendientes de la cola. En otro estado muestra el estado de la orden y un botón para volver.

**Paso 1: foto**

- **FR-004**: El paso 1 MUST mostrar la cámara trasera con el encuadre de esquinas, "Capture the unloaded cargo", "Frame all pallets in the photo", "Photo will be timestamped and geotagged automatically", "Tap to capture · Hold steady for best quality", el disparador y el botón de flash.
- **FR-005**: El permiso de cámara MUST pedirse en contexto, con una explicación previa. Si está negado, la pantalla MUST explicarlo y ofrecer abrir los ajustes del teléfono.
- **FR-006**: Después de capturar, la app MUST mostrar la foto con "Retake" y "Use photo". "Use photo" guarda la foto en el teléfono con su hora de captura y pasa al paso 2.
- **FR-007**: La foto MUST guardarse como JPEG de 10 MB o menos.
- **FR-008**: La foto del POD MUST salir solo de la cámara en el paso 1. El botón de galería del mockup no se muestra y no hay otra forma de adjuntar una foto guardada.
- **FR-009**: Lo capturado y no enviado MUST guardarse como borrador de la orden en el almacenamiento de la app a medida que el conductor avanza (foto, firma, nombre, rol, notas y el paso actual). La X de cualquier paso pregunta "Discard this delivery?": si el conductor confirma, el borrador y sus archivos se borran y vuelve a la orden activa; si cancela, sigue en el paso. Si la app se cierra, queda en segundo plano o el teléfono se reinicia, el borrador se conserva y "Complete delivery" retoma en el paso donde estaba. El borrador se borra también cuando el POD se registra o entra en la cola (sus archivos pasan al POD encolado), y cuando vence según FR-028. Hay a lo sumo un borrador por orden y conductor.

**Paso 2: firma**

- **FR-010**: El paso 2 MUST mostrar la foto con "Photo captured", su hora de captura en Melbourne y el suburbio de entrega, y "Retake", que vuelve al paso 1 conservando firma, nombre y rol.
- **FR-011**: El paso 2 MUST tener un recuadro de firma con "Sign here" y "Clear", el campo "Receiver's name" (obligatorio, 2 a 120 caracteres, sin espacios al inicio ni al final) y "Role or title (optional)" (hasta 100 caracteres).
- **FR-012**: "Complete delivery" MUST validar que haya firma y nombre. Con la firma vacía muestra "Ask the receiver to sign"; con el nombre inválido, el error en el campo.
- **FR-013**: Al avanzar, la firma MUST guardarse en el teléfono como imagen PNG con la hora de firma.
- **FR-014**: El pie del paso 2 MUST mostrar el número de orden, los pallets y lo que cobra el conductor en AUD ("Order TC-2026-00342 · 6 pallets · $336.00 to payout").
- **FR-015**: El paso 2 MUST mostrar la distancia del teléfono a la dirección de entrega de la orden como dato informativo, sin bloquear el avance. A 200 m o menos: "Location verified", la dirección de entrega y "Within <n> m", en verde. A más de 200 m: "<n> km from the delivery address", en ámbar. Sin permiso de ubicación o sin posición, la fila no se muestra. El umbral de 200 m es una constante con nombre.

**Paso 3: confirmar**

- **FR-016**: El paso 3 MUST mostrar "Review & confirm", la tarjeta "Delivered to <suburbio de entrega>" con la dirección de entrega, y las filas "Arrived" (hora en que la orden llegó a AT_DELIVERY, del historial o del cambio pendiente), "Unloaded" (hora de la foto y minutos desde la llegada), "Signed by", "Role" (solo si se cargó) y "Pallets delivered" (los pallets de la orden).
- **FR-017**: El paso 3 MUST mostrar "Proof of delivery" con las miniaturas de la foto (hora y suburbio) y la firma (nombre y hora). La foto se abre en grande al tocarla.
- **FR-018**: El paso 3 MUST tener "Delivery notes" opcional, de hasta 1000 caracteres, con contador.
- **FR-019**: El paso 3 MUST mostrar "Earnings for this order" con lo que cobra el conductor, en AUD.
- **FR-020**: "← Edit signature" MUST volver al paso 2 con todo lo cargado.

**Envío**

- **FR-021**: "Submit & Mark Delivered" MUST deshabilitarse al primer toque y mostrar que está enviando.
- **FR-022**: El envío MUST seguir el contrato: pedir una URL de subida para la foto y otra para la firma, subir cada archivo directo con su URL (sin credenciales de la app), y registrar el POD con las dos claves, el nombre, el rol y las notas si existen, y la ubicación del teléfono si hay permiso. Si una URL venció, pide otra en vez de fallar.
- **FR-023**: Con el POD registrado, la orden MUST quedar DELIVERED en la app, el conductor ve "Delivery complete" y vuelve a Home; el seguimiento GPS de la orden se detiene.
- **FR-024**: Si el back rechaza el POD con un error que no se arregla reintentando, la app MUST mostrar un mensaje que lo explique y no reintentar. El borrador queda; si la orden ya no está en AT_DELIVERY, vence como dice FR-028.

**Sin red**

- **FR-025**: Si no hay red, o el envío falla por falta de red, un error del servidor, un límite de pedidos o una sesión vencida, el POD MUST entrar en la cola offline de E2 como un nuevo tipo de acción, sin crear otra cola. El conductor ve "Saved. It will sync when you're back online" y vuelve a Home.
- **FR-026**: La foto y la firma de un POD encolado MUST vivir en el almacenamiento de la app; la cola guarda la referencia, no los archivos. Sobreviven al cierre de la app, al reinicio del teléfono y al logout.
- **FR-027**: Mientras el POD está en la cola, la orden MUST figurar "Delivered" con "Pending sync" en Home y en la orden, y no ser la orden en curso.
- **FR-028**: Cuando la cola manda el POD MUST respetar el orden de E2 (nada de una orden sale antes que un cambio anterior de la misma orden), recordar las claves de los archivos ya subidos para no subirlos dos veces y, si sale bien, borrar los archivos del teléfono. Si el back lo rechaza, el POD sale de la cola y MUST volver a ser el borrador de la orden en el paso 3, con foto, firma, nombre, rol y notas; la evidencia nunca se borra al cerrar el aviso. Lo mismo vale para un POD que sale de la cola porque se rechazó un cambio anterior de la misma orden.
  - Si la orden sigue en AT_DELIVERY, el aviso dice que el POD no se aceptó y que se puede enviar de nuevo; el borrador no vence y el conductor reintenta desde el paso 3.
  - Si la orden ya no está en AT_DELIVERY (cancelada, en otro estado, reasignada o inexistente para el conductor), el aviso lo dice y el borrador vence a los `POD_REJECTED_DRAFT_RETENTION_DAYS` (7) días del rechazo. Al abrir la app y al volver al frente, la app borra los borradores vencidos con sus archivos. Si antes de vencer la orden vuelve a AT_DELIVERY y el conductor abre el flujo, el borrador deja de vencer.
- **FR-029**: La cola MUST tener como máximo un POD por orden.

**Web y nativo**

- **FR-030**: Cada paso con cámara o firma MUST tener un sustituto en Expo web para Playwright y el revisor de UI, y un flujo en `.maestro/` para el emulador.

### Key Entities

- **Borrador de POD**: lo que el conductor va capturando antes de enviar, guardado en el teléfono: orden, conductor, paso actual, foto (archivo y hora de captura), firma (archivo y hora), nombre y rol del receptor, notas y, si volvió de un rechazo con la orden fuera de AT_DELIVERY, su fecha de vencimiento. Uno por orden; se borra al descartar, al registrar, al encolar o al vencer.
- **POD encolado**: una acción de la cola offline de E2 con su propio tipo. Lleva la orden, las referencias a los dos archivos, los datos del receptor, las notas, la ubicación si la hubo, la hora del toque y, a medida que se suben, las claves de los archivos.
- **POD registrado**: la confirmación de entrega que devuelve el back dentro de la orden (foto, firma, quién firmó, rol, ubicación de la firma, notas y horas).

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: Un conductor completa los tres pasos y envía el POD en menos de 90 segundos desde que toca "Complete delivery", sin contar el tiempo que tarda el receptor en firmar.
- **SC-002**: El 100 % de los POD confirmados sin red llegan al back cuando vuelve la conexión, aun después de cerrar la app o reiniciar el teléfono, o vuelven a ser el borrador de la orden si el back los rechaza. Ninguna foto ni firma se pierde por un rechazo.
- **SC-003**: Ningún POD se registra dos veces por un doble toque o un reintento.
- **SC-004**: Cada control táctil del flujo mide al menos 60 px y todo el texto, al menos 16 pt.
- **SC-005**: Con red, el conductor vuelve a Home con la orden entregada en menos de 10 segundos después de tocar "Submit & Mark Delivered" en una conexión 4G normal.

## Assumptions

- **El contrato manda.** El POD se registra con `POST /orders/{id}/pod` y cada archivo pide su URL con `POST /orders/{id}/pod/upload-url` (asset `photo` o `signature`). El back pasa la orden a DELIVERED al registrar el POD: la app no manda un cambio de estado aparte.
- **Las horas del POD (hueco 6).** El contrato no recibe la hora de la foto ni la de la firma: el back registra las suyas al recibir el POD. Un POD encolado queda con la hora de sincronización, como los cambios de estado de E2. La app muestra las horas del teléfono solo mientras el POD está pendiente.
- **"Pallets delivered"** muestra los pallets de la orden. El contrato no tiene un conteo de pallets entregados, así que no hay un "6 of 6" editable.
- **"Earnings"** es el pago al conductor de la orden. La frase del mockup sobre el día de pago ("You'll be paid on Wednesday...") no tiene respaldo en el contrato y no se muestra.
- **El geotag** es la ubicación que se manda con el POD y la que se muestra en pantalla (el suburbio de entrega). La app no escribe metadatos dentro del archivo de la foto.
- **La celebración** del mockup se reduce a una confirmación "Delivery complete" antes de volver a Home; sin confeti.
- **"Location verified" no es una verificación del back.** El contrato no valida la distancia; la fila solo informa al conductor. El nombre del lugar del mockup ("Woolworths DC Mulgrave") no existe en el contrato: se muestra la dirección de entrega.
- **El ícono de arriba a la derecha del paso 1** no tiene función descrita en el mockup y no se incluye.
- **Reutiliza lo de E2 y E5**: la cola offline de `src/offline/` y el helper de subidas de `src/uploads/`.
- **La firma vale en cualquier orientación** del teléfono que la app ya soporte; no se agrega una vista horizontal propia.
