import { Pressable, StyleSheet, View } from "react-native";

import { useFatigueAction } from "@/fatigue/mutations";
import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  colors,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";
import { Text } from "@/ui/text";

import {
  SAVING_LABEL,
  START_DAY_LABEL,
  startFailureMessage,
} from "./start-day-texts";

// Con una orden en curso y el día sin empezar: avisa sin tapar la orden. El
// botón es secundario, y sirve también para reintentar.
export function DayNotStartedNotice(): React.JSX.Element {
  const startDay = useFatigueAction("start-day");
  const label = startDay.isPending ? SAVING_LABEL : START_DAY_LABEL;

  return (
    <View
      testID="day-not-started-notice"
      accessibilityLiveRegion="polite"
      style={styles.notice}
    >
      <Text style={styles.text}>Your fatigue day has not started.</Text>
      {startDay.isError && (
        <Text style={styles.error}>{startFailureMessage(startDay.error)}</Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{
          disabled: startDay.isPending,
          busy: startDay.isPending,
        }}
        disabled={startDay.isPending}
        onPress={() => startDay.mutate()}
        style={({ pressed }) => [
          styles.button,
          (pressed || startDay.isPending) && styles.buttonDim,
        ]}
      >
        <Text style={styles.buttonText}>{label}</Text>
      </Pressable>
    </View>
  );
}

const DIM_OPACITY = 0.7;

const styles = StyleSheet.create({
  notice: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: semantic.warning.accent,
    backgroundColor: semantic.warning.background,
  },
  text: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
  error: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: semantic.danger.background,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  button: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  buttonDim: { opacity: DIM_OPACITY },
  buttonText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
});
