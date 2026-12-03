import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  type SemanticTone,
} from "@/theme/tokens";

import { statusLabelOf } from "./labels";
import type { IncidentStatus } from "./types";

const NEUTRAL_TONE = {
  background: colors.surface,
  accent: colors.border,
  text: colors.text,
};

const TONE_BY_STATUS: Record<IncidentStatus, SemanticTone> = {
  OPEN: "warning",
  IN_REVIEW: "info",
  SOLVED: "success",
};

// El estado va siempre como texto; el color solo lo refuerza.
export function StatusBadge({ status }: { status: IncidentStatus }) {
  const label = statusLabelOf(status);
  // Un estado que el contrato no declara no tiene semáforo: se ve neutro.
  const toneName = Object.hasOwn(TONE_BY_STATUS, status)
    ? TONE_BY_STATUS[status]
    : undefined;
  const tone = toneName === undefined ? NEUTRAL_TONE : semantic[toneName];

  return (
    <View
      accessible
      accessibilityLabel={`Status: ${label}`}
      style={[
        styles.badge,
        { backgroundColor: tone.background, borderColor: tone.accent },
      ]}
    >
      <Text style={[styles.text, { color: tone.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  text: { fontFamily: fontFamily.semibold, fontSize: fontSize.body },
});
