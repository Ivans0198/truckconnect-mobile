import type { components } from "@/api/schema";

// Por qué falló aceptar o rechazar una orden. Los tres casos que el conductor
// distingue: sin red, "reintenta en un momento" y un rechazo del back.
export type OrderActionError =
  | { kind: "offline" }
  | { kind: "rate-limited" }
  | { kind: "rejected"; message: string };

type ApiError = components["schemas"]["ApiErrorDto"];

const TOO_MANY_REQUESTS = 429;
const FALLBACK_MESSAGE = "Something went wrong. Try again.";

export const RATE_LIMITED_MESSAGE = "Too many attempts, try again in a moment";

export class OrderActionFailed extends Error {
  readonly error: OrderActionError;

  constructor(error: OrderActionError) {
    super(error.kind === "rejected" ? error.message : error.kind);
    this.name = "OrderActionFailed";
    this.error = error;
  }
}

// Un fetch que lanza no llegó al servidor: se lee como falta de red.
export function offlineFailure(): OrderActionError {
  return { kind: "offline" };
}

export function classifyResponseFailure(
  status: number,
  body: ApiError | undefined,
): OrderActionError {
  if (status === TOO_MANY_REQUESTS) return { kind: "rate-limited" };
  const message = body?.message;
  if (!message || message.length === 0) {
    return { kind: "rejected", message: FALLBACK_MESSAGE };
  }
  return {
    kind: "rejected",
    message: Array.isArray(message) ? message.join(". ") : message,
  };
}

// El texto del aviso; `offlineText` dice qué no se hizo ("The order was not
// accepted").
export function describeActionError(
  error: OrderActionError,
  offlineText: string,
): string {
  switch (error.kind) {
    case "offline":
      return `No connection. ${offlineText}`;
    case "rate-limited":
      return RATE_LIMITED_MESSAGE;
    case "rejected":
      return error.message;
  }
}
