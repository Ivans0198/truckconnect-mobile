import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
  semantic,
} from "@/theme/tokens";

export const TITLE_ID = "confirm-dialog-title";

export type ConfirmDialogProps = {
  visible: boolean;
  title: string;
  // Lo que el conductor tiene que saber antes de confirmar.
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

type ConfirmDialogCardProps = Omit<ConfirmDialogProps, "visible">;

// La tarjeta es lo que el lector de pantalla anuncia como diálogo; la usan el
// Modal nativo y el overlay web, que solo difieren en el contenedor.
export function ConfirmDialogCard({
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogCardProps): React.JSX.Element {
  return (
    <View
      accessibilityViewIsModal
      role="dialog"
      aria-modal
      aria-labelledby={TITLE_ID}
      testID="confirm-dialog"
      style={styles.card}
    >
      <Text nativeID={TITLE_ID} accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {message === undefined ? null : (
        <Text style={styles.message}>{message}</Text>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={onConfirm}
        style={({ pressed }) => [
          styles.button,
          styles.confirm,
          pressed && styles.confirmPressed,
        ]}
      >
        <Text style={styles.confirmText}>{confirmLabel}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={onCancel}
        style={({ pressed }) => [
          styles.button,
          styles.cancel,
          pressed && styles.cancelPressed,
        ]}
      >
        <Text style={styles.cancelText}>{cancelLabel}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.lg,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  message: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  button: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
  },
  confirm: { backgroundColor: semantic.danger.accent },
  confirmPressed: { backgroundColor: semantic.danger.text },
  confirmText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
  cancel: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cancelPressed: { backgroundColor: colors.surfaceMuted },
  cancelText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
});
