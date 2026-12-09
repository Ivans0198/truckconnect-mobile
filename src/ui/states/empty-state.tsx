import { Pressable, StyleSheet, View } from "react-native";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";
import { Text } from "@/ui/text";

type EmptyStateProps = {
  // Sin el relleno propio: para cuando el contenedor ya trae sus márgenes.
  flush?: boolean;
  testID?: string;
  // Sin frase, solo la acción: la pantalla ya lo dijo en otro lugar.
  message?: string;
  // Una frase más bajo el mensaje, para decir qué hacer a continuación.
  description?: string;
  action?: {
    label: string;
    onPress: () => void;
    // `secondary` va con borde: para cuando otra acción de la pantalla es la
    // principal (Home: "Start Day").
    variant?: "primary" | "secondary";
  };
};

export function EmptyState({
  message,
  description,
  action,
  flush = false,
  testID,
}: EmptyStateProps): React.JSX.Element {
  return (
    <View testID={testID} style={[styles.box, flush && styles.flush]}>
      {message === undefined ? null : (
        <Text style={styles.message}>{message}</Text>
      )}
      {description === undefined ? null : (
        <Text style={styles.description}>{description}</Text>
      )}
      {action === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [
            styles.button,
            action.variant === "secondary" ? styles.secondary : styles.primary,
            pressed &&
              (action.variant === "secondary"
                ? styles.secondaryPressed
                : styles.primaryPressed),
          ]}
        >
          <Text
            style={[
              styles.buttonText,
              action.variant === "secondary" && styles.secondaryText,
            ]}
          >
            {action.label}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.lg,
    padding: spacing.lg,
    alignItems: "stretch",
    borderRadius: radius.card,
    backgroundColor: colors.surface,
  },
  flush: { padding: 0, backgroundColor: "transparent" },
  message: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textAlign: "center",
  },
  description: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textAlign: "center",
  },
  button: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
  },
  primary: { backgroundColor: colors.primary },
  secondary: { borderWidth: 2, borderColor: colors.primary },
  primaryPressed: { backgroundColor: colors.primaryPressed },
  secondaryPressed: { backgroundColor: colors.primaryTint },
  buttonText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
  secondaryText: { color: colors.primary },
});
