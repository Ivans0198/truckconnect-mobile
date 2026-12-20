import { useState } from "react";

import { FormButton } from "@/compliance/form-button";
import { addEvidence } from "@/evidence/add-evidence";
import { EvidenceCard } from "@/evidence/evidence-card";
import { EvidenceList } from "@/evidence/evidence-list";
import { EvidencePicker } from "@/evidence/evidence-picker";
import { useEvidence } from "@/evidence/use-evidence";
import { FileNotices } from "@/orders/file-notices";

import type { PodOrder } from "./pod-files";

// Fotos o documentos además de la foto y la firma: opcionales.
export function ExtraEvidence({
  order,
}: {
  order: PodOrder;
}): React.JSX.Element {
  const [isAdding, setIsAdding] = useState(false);
  const { driverId, orderId } = order;
  const evidence = useEvidence({
    driverId,
    orderId,
    stage: "DELIVERY",
    enabled: true,
  });
  return (
    <EvidenceCard title="Extra photos or documents">
      <FileNotices orderId={orderId} />
      <EvidenceList evidence={evidence} />
      {isAdding ? (
        <EvidencePicker
          onPick={(file) =>
            addEvidence({ driverId, orderId, stage: "DELIVERY", file })
          }
        />
      ) : (
        <FormButton label="Add more" onPress={() => setIsAdding(true)} />
      )}
    </EvidenceCard>
  );
}
