import { StyleSheet, View } from "react-native";

import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";
import { Text } from "@/ui/text";

import type { FatigueStatus } from "./types";

// El mismo umbral con el que el panel admin marca "Day not closed" (admin #35).
const UNCLOSED_AFTER_MS = 24 * 60 * 60_000;

// El back sigue sumando horas a un día sin DAY_END: pasado el umbral, esas
// horas ya no dicen nada sobre el turno.
export function isDayNotClosed(status: FatigueStatus, now: Date): boolean {
  if (status.state === "off_duty" || status.dayStartedAt === null) return false;
  return now.getTime() - Date.parse(status.dayStartedAt) > UNCLOSED_AFTER_MS;
}

export function DayNotClosedNotice(): React.JSX.Element {
  return (
    <View accessibilityLiveRegion="polite" style={styles.notice}>
      <Text style={styles.title}>Day not closed</Text>
      <Text style={styles.body}>
        Your day started more than 24 hours ago and was never ended. End your
        day to see your hours again.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.warning.background,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: semantic.warning.text,
    textAlign: "center",
  },
  body: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.warning.text,
    textAlign: "center",
  },
});
