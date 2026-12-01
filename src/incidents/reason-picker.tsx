import { ChoiceField, type Choice } from "./choice-field";
import { INCIDENT_REASON_LABELS } from "./labels";
import type { IncidentReason } from "./types";

const REASON_CHOICES: readonly Choice[] = Object.entries(
  INCIDENT_REASON_LABELS,
).map(([id, label]) => ({ id, label }));

const NO_REASON_TEXT = "Choose a reason";

type ReasonPickerProps = {
  selected: IncidentReason | null;
  onSelect: (reason: IncidentReason) => void;
};

// Los once motivos del contrato, en su orden.
export function ReasonPicker({
  selected,
  onSelect,
}: ReasonPickerProps): React.JSX.Element {
  return (
    <ChoiceField
      label="Reason"
      testID="incident-reason"
      valueText={selected ? INCIDENT_REASON_LABELS[selected] : NO_REASON_TEXT}
      choices={REASON_CHOICES}
      selectedId={selected}
      onSelect={(id) => {
        const reason = Object.keys(INCIDENT_REASON_LABELS).find(
          (key): key is IncidentReason => key === id,
        );
        if (reason !== undefined) onSelect(reason);
      }}
    />
  );
}
