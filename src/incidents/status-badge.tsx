import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  type SemanticTone,
} from "@/theme/tokens";

import { INCIDENT_STATUS_LABELS } from "./labels";
import type { IncidentStatus } from "./types";

const TONE_BY_STATUS: Record<IncidentStatus, SemanticTone> = {
  OPEN: "warning",
  IN_REVIEW: "info",
  SOLVED: "success",
};

// El estado va siempre como texto; el color solo lo refuerza.
export function StatusBadge({ status }: { status: IncidentStatus }) {
  const label = INCIDENT_STATUS_LABELS[status];
  const tone = semantic[TONE_BY_STATUS[status]];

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
