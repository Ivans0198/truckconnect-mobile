# El POD en la cola offline

Extiende el contrato de E2
(`specs/84-ordenes-run-activo/contracts/offline-queue.md`); lo que no se dice
aquí no cambia. Tipos en [../data-model.md](../data-model.md).

## Interfaz nueva

```ts
// src/pod/enqueue-pod.ts. No agrega un segundo POD de la misma orden: si ya
// hay uno, devuelve ese.
enqueuePod(input: Omit<PodPayload, "kind">, driverId: string): QueuedAction;

// src/offline/queue-store.ts: cambio inmutable de un elemento (las claves).
patch(id: string, changes: Partial<PodPayload>): void;

// src/pod/send-pod.ts: el único envío, con red o desde la cola.
sendPod(pod: PodPayload, deps: { onKey(asset, key): void }): Promise<PodSendResult>;

// src/offline/pod-sender.ts: el sender del kind "pod".
createPodSender(queryClient: QueryClient): Sender<"pod">;

// src/pod/draft-store.ts: un POD que sale de la cola sin registrarse vuelve
// a ser el borrador de su orden (FR-028). `order` es la orden real, si se
// pudo leer; sin ella, el borrador vence como si la orden no siguiera en
// AT_DELIVERY.
restoreRejectedPod(action: Extract<QueuedAction, { kind: "pod" }>, order: Order | null): void;
purgeExpiredDrafts(now: number): void;

// src/offline/drain.ts: DrainDeps suma un aviso de lo que sale de la cola sin
// mandarse (los elementos detrás de un rechazo), para que el POD se recupere.
onDropped?: (actions: QueuedAction[], order: Order | null) => void;
// Para eso el resultado `rejected` de `SendResult` suma `order: Order | null`
// (la orden real que leyó el sender, si la pudo leer).

// src/pod/pod-files.ts (+ .web.ts)
podFolderOf(driverId: string, orderId: string): Directory;
keepPhoto(cacheUri: string, driverId: string, orderId: string): Promise<CapturedFile>;
writeSignature(pngBase64: string, driverId: string, orderId: string): Promise<CapturedFile>;
discardPodFiles(driverId: string, orderId: string): void;
```

## Reglas

1. **Orden.** El POD respeta la regla 1 de la cola: si el cambio a
   AT_DELIVERY de la orden sigue en la cola, el POD espera detrás.
2. **Claves.** Cada archivo subido guarda su `fileKey` con `patch` antes de
   seguir. Un reintento sube solo lo que falta y registra con las claves
   guardadas. Una clave vieja que el back rechaza al registrar es un rechazo
   (R8), no un reintento infinito.
3. **Resultados** del sender:
   - `done`: sale de la cola, se borra la carpeta de archivos y se invalidan
     `["orders"]`.
   - `retry`: queda, como en E2.
   - `rejected`: `pod-sender` pide la orden. DELIVERED con `pod` cuenta como
     `done`. Si no, el POD sale de la cola con un `QueueNotice` y
     `restoreRejectedPod` lo vuelve borrador en el paso 3:
     - orden en AT_DELIVERY: aviso "Order TC-...: your proof of delivery was
       not accepted. Open the order to send it again."; el borrador no vence;
     - orden en otro estado, cancelada o inexistente para el conductor (403,
       404): aviso "Order TC-... was cancelled / is now ... / is no longer
       assigned to you. Your proof of delivery was not sent. The photo and
       signature are kept on this phone for 7 days."; el borrador vence a los
       `POD_REJECTED_DRAFT_RETENTION_DAYS`.
4. **Arrastre.** Si la cola descarta un POD porque se rechazó un cambio de
   estado anterior de la misma orden, `onDropped` lo recibe con la orden real
   que leyó `order-status-sender`, y `restoreRejectedPod` le da el mismo
   trato.
5. **Archivos.** Viven en `Paths.document/pod/<driverId>/<orderId>/`. Los
   borran solo: el registro exitoso, el descarte del borrador (X) y el
   vencimiento de un borrador rechazado. Cerrar un aviso y el logout no borran
   nada.
6. **Lo que se ve.** Con un POD en la cola, `applyPendingChanges` devuelve la
   orden en DELIVERED con `hasPendingSync` y `pendingDelivery`; Home la
   muestra "Delivered" con "Pending sync" y `useTrackingSync` deja de
   seguirla.
