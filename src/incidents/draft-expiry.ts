import type { RejectedIncidentDraft } from "./types";

export const DAY_MS = 86_400_000;

// Los días que faltan, redondeados hacia arriba: con 11 días y 1 hora el
// conductor lee 12, nunca un número que le quite tiempo. Mínimo 0.
export function daysUntilDeletion(expiresAt: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / DAY_MS));
}

export function deletionTextOf(days: number): string {
  if (days === 0) return "Deleted today";
  return `Deleted in ${days} ${days === 1 ? "day" : "days"}`;
}

// Vence desde `expiresAt` inclusive.
export function isExpired(
  draft: Pick<RejectedIncidentDraft, "expiresAt">,
  now: number,
): boolean {
  return now >= Date.parse(draft.expiresAt);
}
