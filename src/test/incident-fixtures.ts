import type {
  Incident,
  IncidentEvidence,
  IncidentPage,
} from "@/incidents/types";

const CREATED_AT = "2026-11-26T22:10:00.000Z";

export function incidentEvidence(
  id: string,
  overrides: Partial<IncidentEvidence> = {},
): IncidentEvidence {
  return {
    id,
    fileKey: `incidents/${id}.jpg`,
    fileMimeType: "image/jpeg",
    fileSizeBytes: 250_000,
    downloadUrl: `https://files.test/incidents/${id}.jpg`,
    createdAt: CREATED_AT,
    ...overrides,
  };
}

export function incident(
  overrides: Partial<Incident> & Pick<Incident, "id">,
): Incident {
  return {
    reason: "VEHICLE_BREAKDOWN",
    status: "OPEN",
    evidence: [],
    reasonOther: null,
    title: "Flat tyre on the Monash",
    description: "Rear left tyre blew out near the Clyde Road exit.",
    driver: { id: "driver-1", fullName: "Test Driver", phone: "+61400000000" },
    orderId: null,
    orderNumber: null,
    reviewerId: null,
    reviewedAt: null,
    solvedAt: null,
    redactedAt: null,
    legalHold: false,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

export const openIncident = incident({
  id: "inc-open",
  orderId: "order-1",
  orderNumber: "TC-1001",
  evidence: [incidentEvidence("ev-1"), incidentEvidence("ev-2")],
});

export const inReviewIncident = incident({
  id: "inc-review",
  status: "IN_REVIEW",
  reviewerId: "reviewer-1",
  reviewedAt: "2026-11-27T00:00:00.000Z",
});

export const solvedIncident = incident({
  id: "inc-solved",
  status: "SOLVED",
  reviewerId: "reviewer-1",
  reviewedAt: "2026-11-27T00:00:00.000Z",
  solvedAt: "2026-11-27T01:00:00.000Z",
});

export const otherReasonIncident = incident({
  id: "inc-other",
  reason: "OTHER",
  reasonOther: "Dock door jammed",
});

export const pdfIncident = incident({
  id: "inc-pdf",
  evidence: [
    incidentEvidence("ev-pdf", {
      fileKey: "incidents/ev-pdf.pdf",
      fileMimeType: "application/pdf",
      downloadUrl: "https://files.test/incidents/ev-pdf.pdf",
    }),
  ],
});

// Lo que deja la retención: el texto y las referencias se borran.
export const redactedIncident = incident({
  id: "inc-redacted",
  status: "SOLVED",
  title: null,
  description: null,
  reasonOther: null,
  driver: null,
  orderId: null,
  orderNumber: null,
  evidence: [],
  redactedAt: "2026-11-28T00:00:00.000Z",
});

export function incidentPage(
  items: Incident[],
  { page = 1, totalPages = 1 }: { page?: number; totalPages?: number } = {},
): IncidentPage {
  return { items, total: items.length, page, limit: 20, totalPages };
}
