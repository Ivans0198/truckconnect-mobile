import type { QueuedAction } from "./types";

const HTTP_BAD_REQUEST = 400;

// La hora que acompaña a un cambio de la cola: la capturada sin red o, si se
// encoló con red y un intento no llegó, la de cuando se encoló. El primer
// intento de un cambio hecho con red va sin hora: la pone el back.
export function occurredAtOf(
  action: Pick<
    Extract<QueuedAction, { kind: "order-status" | "pod" }>,
    "occurredAt" | "attempts" | "createdAt"
  >,
): string | undefined {
  if (action.occurredAt !== undefined) return action.occurredAt;
  return action.attempts > 0 ? action.createdAt : undefined;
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
