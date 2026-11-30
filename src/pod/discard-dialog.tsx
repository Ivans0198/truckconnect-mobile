import { ConfirmDialog } from "@/ui/confirm-dialog";

type DiscardDialogProps = {
  visible: boolean;
  onDiscard: () => void;
  onKeepEditing: () => void;
};

// Un Modal propio y no Alert.alert, que no hace nada en web (R13): el
// ConfirmDialog del proyecto ya es un Modal con su variante web.
export function DiscardDialog({
  visible,
  onDiscard,
  onKeepEditing,
}: DiscardDialogProps): React.JSX.Element {
  return (
    <ConfirmDialog
      visible={visible}
      title="Discard this delivery?"
      message="The photo and signature you captured will be deleted."
      confirmLabel="Discard"
      cancelLabel="Keep editing"
      onConfirm={onDiscard}
      onCancel={onKeepEditing}
    />
  );
}
