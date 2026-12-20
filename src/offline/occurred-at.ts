import { onlineManager } from "@tanstack/react-query";

import { laneOf } from "./lane";
import type { QueuedAction } from "./types";

const HTTP_BAD_REQUEST = 400;

function wasAnswered(action: QueuedAction): boolean {
  return action.kind === "pod" && action.serverAnswered === true;
}

function withTapTime(action: QueuedAction): QueuedAction {
  if (
    action.kind === "incident" ||
    action.kind === "evidence" ||
    action.occurredAt !== undefined ||
    wasAnswered(action)
  ) {
    return action;
  }
  const tappedAt =
    action.kind === "pod"
      ? (action.submittedAt ?? action.createdAt)
      : action.createdAt;
  return { ...action, occurredAt: tappedAt };
}

// La cola tras un intento que falló. Solo si el primer intento no salió por
// falta de red el cambio se hizo sin red, y con él lo que ya esperaba detrás
// en su orden. Una respuesta del back (5xx, 429, 401) no agrega ninguna hora.
export function afterFailedAttempt(
  actions: readonly QueuedAction[],
  ids: readonly string[],
  { offline }: { offline: boolean },
): QueuedAction[] {
  const firstWithoutNetwork = actions.filter(
    (action) =>
      offline &&
      ids.includes(action.id) &&
      action.attempts === 0 &&
      !wasAnswered(action),
  );
  return actions.map((action) => {
    const isBehind = firstWithoutNetwork.some(
      (failed) =>
        failed.driverId === action.driverId &&
        laneOf(failed) === laneOf(action),
    );
    const timed = isBehind ? withTapTime(action) : action;
    if (!ids.includes(action.id)) return timed;
    const hasNetworkHistory = offline || action.networkFailed === true;
    return {
      ...timed,
      attempts: action.attempts + 1,
      ...(hasNetworkHistory ? { networkFailed: offline } : {}),
    };
  });
}

// Lo que se encola ahora se hizo sin red si el teléfono lo dice o si la cola
// de su orden viene fallando por falta de red (el aviso del sistema puede
// tardar en llegar).
export function timeIfOffline(
  change: { driverId: string; orderId: string },
  actions: readonly QueuedAction[],
  now: string,
): { occurredAt?: string } {
  const isFailing = actions.some(
    (action) =>
      action.networkFailed === true &&
      action.driverId === change.driverId &&
      laneOf(action) === change.orderId,
  );
  return !onlineManager.isOnline() || isFailing ? { occurredAt: now } : {};
}

type ApiResult = { error?: unknown; response: Response };

function isOccurredAtRejection({ error, response }: ApiResult): boolean {
  if (response.status !== HTTP_BAD_REQUEST) return false;
  if (typeof error !== "object" || error === null || !("message" in error)) {
    return false;
  }
  const { message } = error;
  const messages: unknown[] = Array.isArray(message) ? message : [message];
  return messages.some(
    (text) => typeof text === "string" && text.includes("occurredAt"),
  );
}

// Manda con la hora y, si el back rechaza esa hora, una sola vez más sin ella:
// es preferible perder la hora real que perder el cambio.
export async function sendWithOccurredAt<T extends ApiResult>(
  occurredAt: string | undefined,
  send: (time: { occurredAt?: string }) => Promise<T>,
): Promise<T> {
  if (occurredAt === undefined) return send({});
  const result = await send({ occurredAt });
  return isOccurredAtRejection(result) ? send({}) : result;
}
