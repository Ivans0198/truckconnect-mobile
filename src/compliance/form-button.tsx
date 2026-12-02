import { Pressable, StyleSheet } from "react-native";
import { Text } from "@/ui/text";

import {
  cameraColors,
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

type FormButtonProps = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "success";
  // Sobre un fondo oscuro (la cámara del POD) el secundario no es una
  // superficie blanca que compita con el principal.
  isOnDark?: boolean;
  isBusy?: boolean;
  isDisabled?: boolean;
  testID?: string;
};

export function FormButton({
  label,
  onPress,
  variant = "secondary",
  isOnDark = false,
  isBusy = false,
  isDisabled = false,
  testID,
}: FormButtonProps): React.JSX.Element {
  // "success" (verde) es el cierre de un flujo; se lee como el primario.
  const isSuccess = variant === "success";
  const isPrimary = variant === "primary" || isSuccess;
  const isInert = isBusy || isDisabled;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: isBusy, disabled: isInert }}
      aria-busy={isBusy}
      disabled={isInert}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        isPrimary ? styles.primary : styles.secondary,
        isSuccess && styles.success,
        !isPrimary && isOnDark && styles.secondaryOnDark,
        pressed && styles.pressed,
        isInert && styles.busy,
      ]}
    >
      <Text
        style={[
          styles.text,
          isPrimary && styles.primaryText,
          !isPrimary && isOnDark && styles.textOnDark,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
  },
  primary: { backgroundColor: colors.primary },
  success: { backgroundColor: semantic.success.text },
  secondary: {
    borderWidth: 2,
    borderColor: semantic.info.accent,
    backgroundColor: colors.surface,
  },
  secondaryOnDark: {
    borderColor: cameraColors.panelBorder,
    backgroundColor: "transparent",
  },
  pressed: { opacity: 0.85 },
  busy: { opacity: 0.6 },
  text: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: semantic.info.text,
  },
  textOnDark: { color: cameraColors.text },
  primaryText: { color: colors.onPrimary },
});
