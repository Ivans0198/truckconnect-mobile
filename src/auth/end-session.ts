import { queryClient } from "@/api/query-client";
import { useQueueStore } from "@/offline/queue-store";
import { stopTracking } from "@/tracking/tracking";

import { useSessionStore } from "./session-store";
import { clearStoredSession, readStoredAccount } from "./token-storage";
import type { SignOutReason } from "./types";

// Los cambios del conductor que nunca llegaron al back. Se sacan de la cola:
// el teléfono ya no es su sesión activa y no debe enviar nada en su nombre.
async function dropUnsyncedChanges(): Promise<number> {
  const account = await readStoredAccount();
  if (!account) return 0;
  const { actions, remove } = useQueueStore.getState();
  const own = actions.filter((action) => action.driverId === account.id);
  remove(own.map((action) => action.id));
  return own.length;
}

async function closeSession(reason: SignOutReason | null): Promise<void> {
  await stopTracking();
  const unsyncedCount =
    reason === "replaced" ? await dropUnsyncedChanges() : undefined;
  await clearStoredSession();
  queryClient.clear();
  useSessionStore.getState().signOut(reason, unsyncedCount);
}

let replacementInFlight: Promise<void> | null = null;

// Primero para el seguimiento (con la sesión aún viva) y se borra lo guardado y
// la caché, y recién después cambia el estado: el guard saca al conductor del
// área interna sin que quede nada suyo detrás.
export function endSession(reason: SignOutReason | null): Promise<void> {
  if (reason !== "replaced") return closeSession(reason);
  // Varios pedidos en vuelo reciben el mismo 401: todos comparten un cierre,
  // para que el segundo no pise el conteo del primero.
  if (useSessionStore.getState().session.status !== "signedIn")
    return replacementInFlight ?? Promise.resolve();
  replacementInFlight ??= closeSession(reason).finally(() => {
    replacementInFlight = null;
  });
  return replacementInFlight;
}
