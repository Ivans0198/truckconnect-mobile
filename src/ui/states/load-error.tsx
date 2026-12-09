import { Pressable, StyleSheet, View } from "react-native";

import type { ApiFailure } from "@/api/api-failure";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";
import { Text } from "@/ui/text";

import { loadErrorMessage, RETRY_LABEL } from "./messages";

type LoadErrorProps = {
  subject: string;
  failure: ApiFailure;
  onRetry: () => void;
  // `screen` ocupa la pantalla; `section` es una caja dentro de ella.
  variant?: "screen" | "section";
  // Razón para `not-found`, que decide la pantalla.
  notFoundReason?: string;
};

// El mensaje se anuncia solo cuando aparece: el conductor no tocó nada.
// "Try again" solo se ofrece si reintentar puede arreglar algo.
export function LoadError({
  subject,
  failure,
  onRetry,
  variant = "screen",
  notFoundReason,
}: LoadErrorProps): React.JSX.Element {
  return (
    <View
      testID="load-error"
      style={[styles.box, variant === "screen" && styles.screen]}
    >
      <Text accessibilityLiveRegion="polite" style={styles.message}>
        {loadErrorMessage(subject, failure, notFoundReason)}
      </Text>
      {failure.isRetryable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={RETRY_LABEL}
          onPress={onRetry}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.buttonText}>{RETRY_LABEL}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: semantic.danger.background,
  },
  screen: { flex: 1, justifyContent: "center" },
  message: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  button: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  pressed: { backgroundColor: colors.primaryPressed },
  buttonText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
});
