import { Pressable, StyleSheet, View } from "react-native";

import { formatAud } from "@/format/money";
import { formatMelbourneDate } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  palette,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";
import { Text } from "@/ui/text";

import { statusLabelOf } from "./order-status-label";
import type { Order } from "./types";

type PastOrderRowProps = { order: Order; onPress: (id: string) => void };

// Entregada y cancelada llevan color y también palabra: nunca solo el color.
function badgeColors(status: string): { background: string; text: string } {
  if (status === "DELIVERED") return semantic.success;
  if (status === "CANCELLED") return semantic.danger;
  return { background: colors.border, text: colors.text };
}

export function PastOrderRow({
  order,
  onPress,
}: PastOrderRowProps): React.JSX.Element {
  const label = statusLabelOf(order.status);
  const date = formatMelbourneDate(order.pickupWindowStart);
  const earnings = formatAud(order.driverPayoutCents);
  const look = badgeColors(order.status);
  return (
    <Pressable
      testID={`past-order-${order.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${order.orderNumber}, ${label}, ${date}, ${order.pickupSuburb} to ${order.deliverySuburb}, earnings ${earnings}`}
      onPress={() => onPress(order.id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <Text style={styles.number}>{order.orderNumber}</Text>
        <View style={[styles.badge, { backgroundColor: look.background }]}>
          <Text style={[styles.badgeText, { color: look.text }]}>{label}</Text>
        </View>
      </View>
      <Text style={styles.route}>
        {`${order.pickupSuburb} → ${order.deliverySuburb}`}
      </Text>
      <View style={styles.bottom}>
        <Text style={styles.date}>{date}</Text>
        <Text style={styles.earnings}>{earnings}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: TOUCH_TARGET_MIN,
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: palette.slate50 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  number: {
    fontVariant: ["tabular-nums"],
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  badgeText: { fontFamily: fontFamily.semibold, fontSize: fontSize.body },
  route: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  bottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  date: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  earnings: {
    fontVariant: ["tabular-nums"],
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
});
