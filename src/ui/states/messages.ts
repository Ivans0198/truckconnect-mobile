import type { ApiFailure, ApiFailureKind } from "@/api/api-failure";

export const RETRY_LABEL = "Try again";

const NOT_FOUND_FALLBACK = "It is no longer available.";

const REASONS: Record<Exclude<ApiFailureKind, "not-found">, string> = {
  offline: "No signal. Check your connection.",
  server: "TruckConnect did not respond. Try again in a moment.",
  forbidden: "Your account cannot see this. Contact the office.",
  "rate-limited": "Too many tries. Wait a moment, then try again.",
  rejected: "Something in the request was not accepted. Contact the office.",
};

// La razón sola, para quien la muestra sin el "Could not load ..." (por
// ejemplo, un envío que falla en vez de una carga).
export function failureReason(
  kind: Exclude<ApiFailureKind, "not-found">,
): string {
  return reasonFor(kind);
}

// La razón de un fallo, sin el "Could not load …": Sign in la usa para decir
// "Could not sign in. <razón>".
export function reasonFor(kind: Exclude<ApiFailureKind, "not-found">): string {
  return REASONS[kind];
}

export const EMPTY_ORDERS_MESSAGE = "No orders for today yet.";

// Dos frases: qué no cargó y por qué. Solo el `subject` ("your hours") y, para
// `not-found`, la razón son de la pantalla (specs/148-endurecimiento R2).
export function loadErrorMessage(
  subject: string,
  failure: ApiFailure,
  notFoundReason: string = NOT_FOUND_FALLBACK,
): string {
  const reason =
    failure.kind === "not-found" ? notFoundReason : reasonFor(failure.kind);
  return `Could not load ${subject}. ${reason}`;
}

export function loadingLabel(subject: string): string {
  return `Loading ${subject}`;
}
