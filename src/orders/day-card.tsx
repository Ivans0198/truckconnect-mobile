import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import { actionErrorOf, useFatigueAction } from "@/fatigue/mutations";
import { formatMelbourneTime } from "@/format/time";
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

import { RETRY_LABEL } from "@/ui/states/messages";

import { tripStepOf } from "./lifecycle";
import type { DayCard as DayCardData } from "./today";

type DayCardProps = {
  card: DayCardData;
  // Para el "done": sin órdenes no es lo mismo que con todas cerradas.
  hasOrders: boolean;
  onOpenOrder: (orderId: string) => void;
  onOpenActive: (orderId: string) => void;
};

const START_LABEL = "Start Day";
const PENDING_LABEL = "Saving...";
const GRADIENT = [palette.emerald600, palette.emerald700] as const;
const GRADIENT_START = { x: 0, y: 0 } as const;
const GRADIENT_END = { x: 1, y: 1 } as const;

// Paths del mockup 10_driver_home.html (Heroicons, viewBox 20).
const CLOCK_PATH =
  "M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z";
const EYE_PATHS = [
  "M10 12a2 2 0 100-4 2 2 0 000 4z",
  "M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z",
];

function Icon({
  paths,
  size,
  color,
}: {
  paths: readonly string[];
  size: number;
  color: string;
}): React.JSX.Element {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 20 20">
        {paths.map((d) => (
          <Path key={d} d={d} fill={color} fillRule="evenodd" />
        ))}
      </Svg>
    </View>
  );
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

// El cambio de forma de la tarjeta (de "Ready to start" a la orden, o un
// error de "Start Day") se anuncia solo: el conductor no vuelve a leerla.
export function DayCard({
  card,
  hasOrders,
  onOpenOrder,
  onOpenActive,
}: DayCardProps): React.JSX.Element {
  const startDay = useFatigueAction("start-day");

  if (card.kind === "ready") {
    const failure = actionErrorOf(startDay.error);
    return (
      <LinearGradient
        testID="day-card"
        accessibilityLiveRegion="polite"
        colors={GRADIENT}
        start={GRADIENT_START}
        end={GRADIENT_END}
        style={styles.card}
      >
        <View style={styles.kickerRow}>
          <Icon paths={[CLOCK_PATH]} size={16} color={colors.onPrimary} />
          <Text style={styles.kicker}>Ready to start</Text>
        </View>
        <Text style={styles.title}>
          {card.orderCount === 0
            ? "No orders today"
            : `${plural(card.orderCount, "order")} today`}
        </Text>
        {card.firstPickup ? (
          <Text style={styles.subtitle}>
            {`First pickup at ${formatMelbourneTime(card.firstPickup.at)} in ${card.firstPickup.suburb}`}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={startDay.isPending ? PENDING_LABEL : START_LABEL}
          accessibilityState={{
            disabled: startDay.isPending,
            busy: startDay.isPending,
          }}
          disabled={startDay.isPending}
          onPress={() => startDay.mutate()}
          style={({ pressed }) => [
            styles.cta,
            (pressed || startDay.isPending) && styles.ctaDim,
          ]}
        >
          <Icon paths={EYE_PATHS} size={20} color={palette.emerald700} />
          <Text style={styles.ctaText}>
            {startDay.isPending ? PENDING_LABEL : START_LABEL}
          </Text>
        </Pressable>
        {startDay.isError ? (
          <View style={styles.error}>
            <Text style={styles.errorText}>{startFailureMessage(failure)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={RETRY_LABEL}
              onPress={() => startDay.mutate()}
              style={({ pressed }) => [
                styles.retry,
                pressed && styles.retryPressed,
              ]}
            >
              <Text style={styles.retryText}>{RETRY_LABEL}</Text>
            </Pressable>
          </View>
        ) : null}
      </LinearGradient>
    );
  }

  if (card.kind === "done") {
    return (
      <View
        testID="day-card"
        accessibilityLiveRegion="polite"
        style={[styles.card, styles.plain]}
      >
        <Text style={styles.plainTitle}>
          {hasOrders
            ? "All orders done for today."
            : "No orders assigned right now."}
        </Text>
        <Text style={styles.plainSubtitle}>New orders will show up here.</Text>
      </View>
    );
  }

  const { order } = card;
  const isActive = card.kind === "in-progress";
  const status = tripStepOf(order.status)?.label ?? "In progress";
  return (
    <View
      testID="day-card"
      accessibilityLiveRegion="polite"
      style={[styles.card, styles.plain]}
    >
      <Text style={styles.plainKicker}>
        {isActive ? "In progress" : "Next order"}
      </Text>
      <Text style={styles.plainTitle}>{order.orderNumber}</Text>
      <Text style={styles.plainSubtitle}>
        {isActive
          ? status
          : `Pickup at ${formatMelbourneTime(order.pickupWindowStart)} in ${order.pickupSuburb}`}
      </Text>
      <Text style={styles.plainSubtitle}>
        {`${order.pickupSuburb} → ${order.deliverySuburb}`}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isActive ? "Open active order" : "View order"}
        onPress={() =>
          isActive ? onOpenActive(order.id) : onOpenOrder(order.id)
        }
        style={({ pressed }) => [
          styles.ctaPrimary,
          pressed && styles.ctaPrimaryPressed,
        ]}
      >
        <Text style={styles.ctaPrimaryText}>
          {isActive ? "Open active order" : "View order"}
        </Text>
      </Pressable>
    </View>
  );
}

function startFailureMessage(
  failure: ReturnType<typeof actionErrorOf>,
): string {
  const prefix = "Could not start your day.";
  if (failure?.kind === "offline") return `${prefix} No connection.`;
  if (failure?.kind === "rate-limited") {
    return `${prefix} Too many attempts, try again in a moment.`;
  }
  if (failure?.kind === "rejected") return `${prefix} ${failure.message}`;
  return `${prefix} Try again.`;
}

const DIM_OPACITY = 0.7;

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xl,
    overflow: "hidden",
  },
  kickerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  kicker: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.onPrimary,
    textTransform: "uppercase",
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.onPrimary,
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.onPrimary,
  },
  cta: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  ctaDim: { opacity: DIM_OPACITY },
  ctaText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: palette.emerald700,
  },
  error: {
    gap: spacing.md,
    marginTop: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.danger.background,
  },
  errorText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  retry: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
  },
  retryPressed: { backgroundColor: colors.primaryPressed },
  retryText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
  plain: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  plainKicker: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.success.text,
    textTransform: "uppercase",
  },
  plainTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  plainSubtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  ctaPrimary: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
  },
  ctaPrimaryPressed: { backgroundColor: colors.primaryPressed },
  ctaPrimaryText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
});
