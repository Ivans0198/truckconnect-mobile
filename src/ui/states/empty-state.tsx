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
  message: string;
  description?: string;
  action?: { label: string; onPress: () => void };
};

export function EmptyState({
  message,
  description,
  action,
}: EmptyStateProps): React.JSX.Element {
  return (
    <View style={styles.box}>
      <Text style={styles.message}>{message}</Text>
      {description === undefined ? null : (
        <Text style={styles.description}>{description}</Text>
      )}
      {action === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.buttonText}>{action.label}</Text>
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
  },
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
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
  },
  pressed: { backgroundColor: colors.primaryPressed },
  buttonText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
});
