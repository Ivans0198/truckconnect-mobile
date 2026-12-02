import { useIncidentDraftStore } from "@/incidents/draft-store";
import type { RejectedIncidentDraft } from "@/incidents/types";
import { DRIVER_ID } from "@/test/queue-fixtures";

export const DRAFT_NOW = Date.parse("2026-12-01T00:00:00.000Z");
const DAY_MS = 86_400_000;

// Un borrador rechazado que vence `daysLeft` días después de DRAFT_NOW.
export function rejectedDraft(
  id: string,
  daysLeft: number,
  overrides: Partial<RejectedIncidentDraft> = {},
): RejectedIncidentDraft {
  return {
    id,
    driverId: DRIVER_ID,
    form: {
      title: `Report ${id}`,
      reason: "SITE_ACCESS_DENIED",
      reasonOther: "",
      description: "Nobody answering at the gate after 20 minutes.",
      orderId: null,
    },
    evidence: [],
    rejectedAt: new Date(DRAFT_NOW - 3 * DAY_MS).toISOString(),
    expiresAt: new Date(DRAFT_NOW + daysLeft * DAY_MS).toISOString(),
    message: "The order is no longer yours.",
    ...overrides,
  };
}

export function seedDrafts(...drafts: RejectedIncidentDraft[]): void {
  useIncidentDraftStore.setState({
    drafts: Object.fromEntries(drafts.map((draft) => [draft.id, draft])),
    openDraftId: null,
  });
}
