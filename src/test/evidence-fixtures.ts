import type { components } from "@/api/schema";

type Evidence = components["schemas"]["OrderEvidenceResponseDto"];

export function evidence(overrides: Partial<Evidence> = {}): Evidence {
  return {
    id: "ev-1",
    orderId: "o1",
    stage: "PICKUP",
    driverId: "driver-1",
    fileKey: "order-evidence/o1/pickup/a.jpg",
    fileMimeType: "image/jpeg",
    fileSizeBytes: 1000,
    latitude: null,
    longitude: null,
    downloadUrl: "https://r2.test/evidence/a.jpg",
    createdAt: "2026-11-27T01:00:00.000Z",
    ...overrides,
  };
}
