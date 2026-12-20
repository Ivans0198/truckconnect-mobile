import type { Order } from "@/orders/types";

import { laneOf } from "./lane";
import { useQueueStore } from "./queue-store";
import type {
  QueuedAction,
  QueueNotice,
  ResultClass,
  SendOutcome,
  SendResult,
  Senders,
} from "./types";

export const QUEUE_RETRY_BASE_MS = 5_000;
export const QUEUE_RETRY_MAX_MS = 120_000;

const FIRST_SUCCESS_STATUS = 200;
const LAST_SUCCESS_STATUS = 299;
// Estos 4xx dicen "ahora no", no "nunca": el cambio se queda.
const RETRYABLE_STATUSES: readonly number[] = [401, 429];
const FIRST_SERVER_ERROR = 500;
const LOST_FILES_NOTICE = "The photos or documents you added were not sent.";

// Función pura: qué hacer con la respuesta de un envío. El 401 se reintenta
// porque el middleware ya renueva la sesión; si la sesión termina, el drenado
// se detiene solo (no hay conductor al que mandarle nada).
export function classifyResult(outcome: SendOutcome): ResultClass {
  if (outcome.kind === "network-error") return "retry";
  const { status } = outcome;
  if (status >= FIRST_SUCCESS_STATUS && status <= LAST_SUCCESS_STATUS) {
    return "done";
  }
  if (status >= FIRST_SERVER_ERROR || RETRYABLE_STATUSES.includes(status)) {
    return "retry";
  }
  return "rejected";
}

// Espera creciente según los intentos ya hechos; nunca se descarta por ellos.
export function retryDelayMs(attempts: number): number {
  return Math.min(QUEUE_RETRY_BASE_MS * 2 ** attempts, QUEUE_RETRY_MAX_MS);
}

export type DrainDeps = {
  driverId: string;
  senders: Senders;
  isOnline: () => boolean;
  // Algo salió de la cola: la pantalla tiene que ponerse al día.
  onSettled?: () => void;
  // Lo que sale de la cola sin mandarse por un rechazo (el rechazado y lo que
  // iba detrás de él en el mismo carril), con la orden real si se pudo leer.
  // Así un POD que no se registró se recupera como borrador.
  onDropped?: (
    actions: QueuedAction[],
    order: Order | null,
    message?: string,
  ) => void;
};

// Estado del único drenado de la app. `generation` invalida el que está en
// vuelo cuando cambia el conductor o se corta la sesión.
let isDraining = false;
let generation = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let rerunWith: DrainDeps | null = null;

export function cancelDrain(): void {
  generation += 1;
  rerunWith = null;
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = null;
}

// El elemento más antiguo del conductor cuyo carril no espera un reintento. Un
// elemento nunca sale si otro anterior de su carril sigue en la cola, porque el
// anterior es siempre el más antiguo de ese carril.
function nextSendable(
  actions: readonly QueuedAction[],
  driverId: string,
  waitingLanes: ReadonlySet<string>,
): QueuedAction | null {
  const candidates = actions
    .filter(
      (action) =>
        action.driverId === driverId && !waitingLanes.has(laneOf(action)),
    )
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  return candidates[0] ?? null;
}

async function sendAction(
  senders: Senders,
  action: QueuedAction,
): Promise<SendResult> {
  try {
    // Cada kind tiene su sender; TypeScript no correlaciona la unión.
    const send = senders[action.kind] as
      ((a: QueuedAction) => Promise<SendResult>) | undefined;
    // Sin sender para este kind no hay nada que probar: se queda en la cola.
    if (send === undefined) return { kind: "retry" };
    return await send(action);
  } catch (error) {
    // Un sender que lanza no probó nada sobre el cambio: se queda en la cola.
    console.error(`Sending the queued change ${action.id} failed`, error);
    return { kind: "retry" };
  }
}

function dropRejected(
  rejected: QueuedAction,
  onlyThis: boolean,
): QueuedAction[] {
  const { actions } = useQueueStore.getState();
  const dropped = actions.filter((action) =>
    onlyThis
      ? action.id === rejected.id
      : action.driverId === rejected.driverId &&
        laneOf(action) === laneOf(rejected),
  );
  useQueueStore.getState().remove(dropped.map((action) => action.id));
  return dropped;
}

// Los archivos que iban detrás de un paso rechazado tampoco salen: el aviso
// lo dice, para que el conductor los vuelva a agregar.
function noticeWithLostFiles(
  notice: QueueNotice,
  rejected: QueuedAction,
  dropped: readonly QueuedAction[],
): QueueNotice {
  const hasLostFiles = dropped.some(
    (action) =>
      action.kind === "evidence" &&
      action.id !== rejected.id &&
      action.isRemoved !== true,
  );
  return hasLostFiles
    ? { ...notice, message: `${notice.message} ${LOST_FILES_NOTICE}` }
    : notice;
}

function scheduleRetry(deps: DrainDeps, attempts: number): void {
  if (retryTimer !== null) clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void drainQueue(deps);
  }, retryDelayMs(attempts));
}

// Una pasada: manda de a uno lo que haya. Devuelve los intentos del reintento
// más viejo si algo tuvo que esperar, o null.
async function runPass(
  deps: DrainDeps,
  runGeneration: number,
): Promise<number | null> {
  const waitingLanes = new Set<string>();
  let retriedAttempts: number | null = null;
  while (deps.isOnline() && runGeneration === generation) {
    const action = nextSendable(
      useQueueStore.getState().actions,
      deps.driverId,
      waitingLanes,
    );
    if (action === null) break;
    const result = await sendAction(deps.senders, action);
    if (runGeneration !== generation) return null;
    if (result.kind === "retry") {
      waitingLanes.add(laneOf(action));
      retriedAttempts = Math.max(retriedAttempts ?? 0, action.attempts);
      useQueueStore
        .getState()
        .recordAttempt([action.id], { offline: result.offline === true });
      continue;
    }
    if (result.kind === "rejected") {
      const dropped = dropRejected(action, result.onlyThis === true);
      useQueueStore
        .getState()
        .addNotice(noticeWithLostFiles(result.notice, action, dropped));
      deps.onDropped?.(dropped, result.order, result.message);
    } else {
      useQueueStore.getState().remove([action.id]);
    }
    deps.onSettled?.();
  }
  return retriedAttempts;
}

// Manda de a uno, en orden, solo lo del conductor de la sesión. Un disparo
// durante un drenado no arranca otro: queda anotado y el que corre lo atiende
// al terminar (así no se pierde si cambió el conductor).
export async function drainQueue(deps: DrainDeps): Promise<void> {
  if (isDraining) {
    rerunWith = deps;
    return;
  }
  isDraining = true;
  const runGeneration = generation;
  let retriedAttempts: number | null;
  try {
    retriedAttempts = await runPass(deps, runGeneration);
  } finally {
    isDraining = false;
  }
  if (rerunWith !== null) {
    const next = rerunWith;
    rerunWith = null;
    await drainQueue(next);
    return;
  }
  if (retriedAttempts !== null && runGeneration === generation) {
    scheduleRetry(deps, retriedAttempts);
  }
}
