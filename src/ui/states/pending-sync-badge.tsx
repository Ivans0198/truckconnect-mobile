import { StyleSheet, View } from "react-native";

import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

import { Text } from "@/ui/text";

export const PENDING_SYNC_LABEL = "Pending sync";

// "1 change" / "3 changes".
export function formatChangeCount(count: number): string {
  return `${count} ${count === 1 ? "change" : "changes"}`;
}

type PendingSyncBadgeProps = {
  // Sin cantidad, solo la marca (la tarjeta de Home).
  count?: number;
};

// La marca de lo que el teléfono guardó y el back todavía no tiene. Va en una
// región viva: aparece y desaparece sin que el conductor toque nada.
export function PendingSyncBadge({
  count,
}: PendingSyncBadgeProps): React.JSX.Element {
  return (
    <View
      accessibilityLiveRegion="polite"
      accessible
      accessibilityLabel={
        count === undefined
          ? PENDING_SYNC_LABEL
          : `${PENDING_SYNC_LABEL}, ${formatChangeCount(count)}`
      }
      style={styles.badge}
    >
      <Text style={styles.text}>{PENDING_SYNC_LABEL}</Text>
      {count === undefined ? null : (
        <Text style={styles.text}>{formatChangeCount(count)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignSelf: "flex-start",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: semantic.warning.background,
  },
  text: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
});
