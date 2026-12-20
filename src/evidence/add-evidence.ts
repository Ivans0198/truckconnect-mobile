import { enqueue } from "@/offline/queue-store";

import { keepEvidenceFile } from "./evidence-files";
import type { EvidenceFile, EvidenceStage } from "./types";

// Todo archivo pasa por la cola, con o sin red: así sale siempre antes que el
// paso de la orden que el conductor dé después.
export async function addEvidence(input: {
  driverId: string;
  orderId: string;
  stage: EvidenceStage;
  file: EvidenceFile;
}): Promise<void> {
  const { driverId, orderId, stage, file } = input;
  const kept = await keepEvidenceFile(driverId, file);
  enqueue(
    { kind: "evidence", orderId, stage, file: kept, fileKey: null },
    driverId,
  );
}
