import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import { formatMelbourneTime } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
  scheduled,
} from "@/theme/tokens";

import { tripStepOf } from "./lifecycle";
import { statusLabelOf } from "./order-status-label";
import {
  PENDING_SYNC_LABEL,
  PendingSyncBadge,
} from "@/ui/states/pending-sync-badge";
import type { OrderBadge, TodayOrder } from "./today";

type BadgeLook = { background: string; text: string; dot: string | null };

const BADGE_LOOKS: Record<OrderBadge, BadgeLook> = {
  "next-up": {
    background: semantic.info.background,
    text: semantic.info.text,
    dot: semantic.info.accent,
  },
  scheduled: {
    background: scheduled.background,
    text: scheduled.text,
    dot: null,
  },
  "in-progress": {
    background: semantic.warning.background,
    text: semantic.warning.text,
    dot: semantic.warning.accent,
  },
  delivered: {
    background: semantic.success.background,
    text: semantic.success.text,
    dot: null,
  },
  cancelled: {
    background: semantic.danger.background,
    text: semantic.danger.text,
    dot: null,
  },
  unknown: {
    background: colors.border,
    text: colors.text,
    dot: null,
  },
};

const BADGE_LABELS: Record<
  Exclude<OrderBadge, "in-progress" | "unknown">,
  string
> = {
  "next-up": "Next up",
  scheduled: "Scheduled",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const weightFormat = new Intl.NumberFormat("en-US");

// "Next up", "Scheduled", "Delivered", "Cancelled" o el paso del viaje.
export function badgeLabelOf({ order, badge }: TodayOrder): string {
  if (badge === "in-progress") {
    return tripStepOf(order.status)?.label ?? "In progress";
  }
  if (badge === "unknown") return statusLabelOf(order.status);
  return BADGE_LABELS[badge];
}

export function formatPallets(count: number): string {
  return `${count} ${count === 1 ? "pallet" : "pallets"}`;
}

export function formatWeight(kg: number): string {
  return `${weightFormat.format(kg)} kg`;
}

type OrderCardProps = { entry: TodayOrder; onPress: () => void };

const ICON_SIZE = 16;
const ICON_STROKE = 1.5;
const PALLET_ICON =
  "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4";
const WEIGHT_ICON =
  "M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3";

function Icon({ path }: { path: string }): React.JSX.Element {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24">
        <Path
          d={path}
          fill="none"
          stroke={colors.textMuted}
          strokeWidth={ICON_STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

// Toda la tarjeta es un botón: el "View →" es solo el aviso de que se abre.
export function OrderCard({
  entry,
  onPress,
}: OrderCardProps): React.JSX.Element {
  const { order, badge, hasPendingSync } = entry;
  const look = BADGE_LOOKS[badge];
  const label = badgeLabelOf(entry);
  const time = formatMelbourneTime(order.pickupWindowStart);
  const isCurrent = badge === "next-up" || badge === "in-progress";
  const pickupDot = isCurrent ? semantic.success.accent : colors.border;
  const deliveryDot = isCurrent ? semantic.danger.accent : colors.border;

  return (
    <Pressable
      testID={`order-card-${order.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${order.orderNumber}, ${label}${hasPendingSync ? `, ${PENDING_SYNC_LABEL}` : ""}, pickup at ${time} in ${order.pickupSuburb}, delivery in ${order.deliverySuburb}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <View style={styles.identity}>
          <View style={[styles.badge, { backgroundColor: look.background }]}>
            {look.dot ? (
              <View style={[styles.badgeDot, { backgroundColor: look.dot }]} />
            ) : null}
            <Text style={[styles.badgeText, { color: look.text }]}>
              {label}
            </Text>
          </View>
          <Text style={styles.number}>{order.orderNumber}</Text>
          {hasPendingSync ? <PendingSyncBadge /> : null}
        </View>
        <Text style={styles.time}>{time}</Text>
      </View>
      <View style={styles.stops}>
        <View style={styles.rail}>
          <View style={[styles.railDot, { backgroundColor: pickupDot }]} />
          <View style={styles.railLine} />
          <View style={[styles.railDot, { backgroundColor: deliveryDot }]} />
        </View>
        <View style={styles.stopTexts}>
          <View>
            <Text style={styles.suburb}>{order.pickupSuburb}</Text>
            <Text style={styles.address}>{order.pickupAddress}</Text>
          </View>
          <View>
            <Text style={styles.suburb}>{order.deliverySuburb}</Text>
            <Text style={styles.address}>{order.deliveryAddress}</Text>
          </View>
        </View>
      </View>
      <View style={styles.footer}>
        <View style={styles.facts}>
          <View style={styles.fact}>
            <Icon path={PALLET_ICON} />
            <Text style={styles.factText}>
              {formatPallets(order.totalPallets)}
            </Text>
          </View>
          <View style={styles.fact}>
            <Icon path={WEIGHT_ICON} />
            <Text style={styles.factText}>
              {formatWeight(order.totalWeightKg)}
            </Text>
          </View>
        </View>
        <Text style={styles.view}>View →</Text>
      </View>
    </Pressable>
  );
}

const DOT_SIZE = 10;
const BADGE_DOT_SIZE = 6;
const RAIL_LINE_MIN = 24;
const LINE_WIDTH = 2;

const styles = StyleSheet.create({
  card: {
    minHeight: TOUCH_TARGET_MIN,
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.background },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  identity: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  badgeDot: {
    width: BADGE_DOT_SIZE,
    height: BADGE_DOT_SIZE,
    borderRadius: radius.full,
  },
  badgeText: { fontFamily: fontFamily.semibold, fontSize: fontSize.body },
  number: {
    fontVariant: ["tabular-nums"],
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  time: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  stops: { flexDirection: "row", gap: spacing.md },
  rail: { alignItems: "center", paddingTop: spacing.xs },
  railDot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: radius.full,
  },
  railLine: {
    flex: 1,
    width: LINE_WIDTH,
    minHeight: RAIL_LINE_MIN,
    marginVertical: spacing.xs,
    backgroundColor: colors.border,
  },
  stopTexts: { flex: 1, gap: spacing.sm },
  suburb: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  address: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  facts: { flexDirection: "row", gap: spacing.md },
  fact: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  factText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  view: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.primary,
  },
});
