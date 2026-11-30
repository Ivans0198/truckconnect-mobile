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
     `done`. Si no, sale de la cola con un `QueueNotice` de `kind: "pod"`; los
     archivos quedan hasta cerrar el aviso.
4. **Archivos.** Viven en `Paths.document/pod/<driverId>/<orderId>/`. Los
   borran solo: el registro exitoso, el cierre de un aviso de POD (si no hay
   otro POD ni borrador de esa orden) y el descarte del borrador. El logout no
   borra nada.
5. **Lo que se ve.** Con un POD en la cola, `applyPendingChanges` devuelve la
   orden en DELIVERED con `hasPendingSync` y `pendingDelivery`; Home la
   muestra "Delivered" con "Pending sync" y `useTrackingSync` deja de
   seguirla.
