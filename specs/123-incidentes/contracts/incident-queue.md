# El incidente en la cola offline

Extiende el contrato de E2
(`specs/84-ordenes-run-activo/contracts/offline-queue.md`) y lo que sumó E3
(`specs/104-pod/contracts/pod-queue.md`). Lo que no se dice aquí no cambia.
Tipos en [../data-model.md](../data-model.md).

## Interfaz nueva o cambiada

```ts
// src/offline/lane.ts (R1). Pura.
laneOf(action: QueuedAction): string;

// src/offline/types.ts (R2)
type QueueNotice =
  | { subject: "order"; orderId: string; orderNumber: string; message: string }
  | { subject: "incident"; draftId: string; message: string };
noticeKeyOf(notice: QueueNotice): string;

// src/offline/queue-store.ts: la clave del aviso reemplaza al orderId.
addNotice(notice: QueueNotice): void;      // reemplaza el de la misma clave
dismissNotice(key: string): void;
patch(id: string, changes: Partial<PodPayload> | Partial<IncidentPayload>): void;

// src/incidents/enqueue-incident.ts. El id de la acción es el reportId de la
// carpeta de archivos (un borrador reenviado conserva el suyo).
enqueueIncident(input: Omit<IncidentPayload, "kind">, options: { driverId: string; id: string }): QueuedAction;

// src/incidents/send-incident.ts (R3): el único envío, con red o desde la cola.
sendIncident(payload: IncidentPayload, deps: { onKey(index: number, fileKey: string): void }): Promise<IncidentSendResult>;

// src/offline/incident-sender.ts
createIncidentSender(queryClient: QueryClient): Sender<"incident">;

// src/incidents/draft-store.ts (R6)
// Guarda expiresAt = ahora + INCIDENT_DRAFT_RETENTION_DAYS (R15).
restoreRejectedIncident(action: Extract<QueuedAction, { kind: "incident" }>, message: string): void;
// Borra los vencidos con su carpeta, menos `keep` (el abierto en el formulario).
purgeExpiredIncidentDrafts(now: number, options?: { keep?: string }): Promise<void>;

// src/incidents/use-incident-draft-purge.ts: al montar y al volver al frente.
useIncidentDraftPurge(): void;

// src/incidents/config.ts (R15)
resolveDraftRetentionDays(value: string | undefined): number;
INCIDENT_DRAFT_RETENTION_DAYS: number; // de EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS, 15 por defecto

// src/incidents/incident-files.ts (+ .web.ts) (R5)
copyEvidence(files: EvidenceFile[], folder: { driverId: string; reportId: string }): Promise<QueuedEvidence[]>;
discardIncidentFiles(folder: { driverId: string; reportId: string }): Promise<void>;
```

## Reglas

1. **Carril propio.** El carril de un incidente es `incident:<action.id>`. No
   espera detrás de los cambios de su orden ni de otros incidentes, y su
   rechazo no saca de la cola nada más. Para `order-status` y `pod` el carril
   sigue siendo `orderId`: su comportamiento no cambia (los tests de E2 y E3
   siguen pasando sin tocarlos).
2. **No es un cambio de la orden.** `applyPendingChanges` y todo lo que lee
   pendientes de una orden consideran solo `order-status` y `pod`. Un
   incidente encolado con `orderId` no marca esa orden con "Pending sync" ni
   cambia su estado.
3. **Claves.** Cada archivo subido guarda su `fileKey` con `patch` antes de
   seguir. Un reintento sube solo los que tienen `fileKey: null` y registra
   con las claves guardadas.
4. **Resultados** del sender:
   - `done`: sale de la cola, se borra la carpeta del reporte y se invalida
     `["incidents"]`.
   - `retry` (sin red, 5xx, 429, 401): queda, como en E2.
   - `rejected` (otro 4xx al pedir una URL o al registrar): sale de la cola
     con un aviso `incident` ("Your report \"<título>\" was not accepted:
     <mensaje del back>. Open it to fix and send it again. It will be deleted
     in <N> days if you don't send it."), y `onDropped` llama
     `restoreRejectedIncident`, que lo vuelve borrador con las claves vacías y
     su vencimiento. La carpeta no se borra.
5. **Archivos.** Viven en `Paths.document/incidents/<driverId>/<reportId>/`.
   Los borran solo el registro exitoso, el descarte de un borrador rechazado,
   el vencimiento de un borrador rechazado y un rechazo directo con red.
   Cerrar un aviso y el logout no borran nada.
6. **Vencimiento.** Un borrador rechazado vence a los
   `INCIDENT_DRAFT_RETENTION_DAYS` días del rechazo (configurable con
   `EXPO_PUBLIC_INCIDENT_DRAFT_RETENTION_DAYS`, 15 por defecto; un valor
   inválido usa 15). `expiresAt` se fija al rechazar y no cambia aunque cambie
   la configuración. Al abrir la app y al volver al frente,
   `purgeExpiredIncidentDrafts` borra los vencidos y su carpeta, menos el que
   está abierto en el formulario. Si el aviso del rechazo sigue visible, se
   quita con su borrador.
7. **Lo que se ve.** "My incidents" lista arriba los borradores rechazados
   ("Not sent", con "Deleted in N days") y los incidentes encolados ("Pending sync") del conductor de
   la sesión. Los avisos `incident` se ven en Home y arriba de "My incidents";
   la orden en curso muestra solo los avisos `order` de su orden.
