import { ConfirmDialog } from "@/ui/confirm-dialog";

export type Captured = "nothing" | "photo" | "photoAndSignature";

const MESSAGES: Record<Captured, string> = {
  nothing: "You haven't captured anything yet.",
  photo: "The photo you took will be deleted.",
  photoAndSignature: "The photo and signature you captured will be deleted.",
};

type DiscardDialogProps = {
  visible: boolean;
  captured: Captured;
  onDiscard: () => void;
  onKeepEditing: () => void;
};

// Un Modal propio y no Alert.alert, que no hace nada en web (R13): el
// ConfirmDialog del proyecto ya es un Modal con su variante web.
export function DiscardDialog({
  visible,
  captured,
  onDiscard,
  onKeepEditing,
}: DiscardDialogProps): React.JSX.Element {
  return (
    <ConfirmDialog
      visible={visible}
      title="Discard this delivery?"
      message={MESSAGES[captured]}
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      onConfirm={onDiscard}
      onCancel={onKeepEditing}
    />
  );
}
