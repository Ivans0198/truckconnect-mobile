// Los límites de RejectOrderDto.reason en docs/openapi.json.
export const REJECT_REASON_MIN = 3;
export const REJECT_REASON_MAX = 500;

export const REJECT_REASONS = [
  "Not enough hours left",
  "Vehicle issue",
  "Can't make the pickup window",
  "Personal reason",
] as const;

// La opción que deja escribir el motivo.
export const REJECT_OTHER = "Other";

export type RejectChoice =
  (typeof REJECT_REASONS)[number] | typeof REJECT_OTHER;

export type RejectReasonProblem = "no-choice" | "too-short" | "too-long";

export type RejectReasonCheck =
  | { valid: true; reason: string }
  | { valid: false; problem: RejectReasonProblem };

type RejectReasonInput = { choice: string | null; otherText: string };

// El texto que se manda es el motivo de la lista tal cual, o lo escrito en
// "Other" sin los espacios de los extremos: el límite del contrato se cuenta
// sobre ese texto recortado.
export function validateRejectReason({
  choice,
  otherText,
}: RejectReasonInput): RejectReasonCheck {
  if (choice === null) return { valid: false, problem: "no-choice" };
  if (choice !== REJECT_OTHER) return { valid: true, reason: choice };
  const reason = otherText.trim();
  if (reason.length < REJECT_REASON_MIN) {
    return { valid: false, problem: "too-short" };
  }
  if (reason.length > REJECT_REASON_MAX) {
    return { valid: false, problem: "too-long" };
  }
  return { valid: true, reason };
}
