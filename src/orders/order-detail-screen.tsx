import { router } from "expo-router";
import { useEffect } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";
import { useNow } from "@/fatigue/use-now";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { AcceptBar } from "./accept-bar";
import { isInProgress } from "./lifecycle";
import {
  CargoCard,
  ClientCard,
  EarningsCard,
  PickupBanner,
  StopsCard,
} from "./order-detail-sections";
import { OrderUnavailableError, useOrder } from "./queries";
import { RoutePreview } from "./route-preview";
import type { Order } from "./types";

const BACK_ARROW_PATH = "M15 19l-7-7 7-7";
const ICON_SIZE = 28;
const ICON_STROKE = 2;
const LOAD_ERROR = "Could not load this order. Check your connection.";
const UNAVAILABLE = "This order is no longer assigned to you";
const SKELETON_BLOCKS = [160, 120, 200];

type OrderDetailScreenProps = { orderId: string };

export function OrderDetailScreen({
  orderId,
}: OrderDetailScreenProps): React.JSX.Element {
  const order = useOrder(orderId);

  if (order.isError) {
    return order.error instanceof OrderUnavailableError ? (
      <Unavailable />
    ) : (
      <LoadError onRetry={() => void order.refetch()} />
    );
  }
  if (!order.data) return <Skeleton />;
  return <OrderDetailBody order={order.data} />;
}

// Lo que el detalle hace según el estado de la orden: solo una asignada se
// acepta o se rechaza aquí; una aceptada o en curso vive en la orden activa.
function OrderDetailBody({ order }: { order: Order }): React.JSX.Element {
  const isAssigned = order.status === "ASSIGNED";
  const isActive =
    !isAssigned && (isInProgress(order.status) || order.status === "DELIVERED");

  useEffect(() => {
    if (isActive) router.replace(`/active/${order.id}`);
  }, [isActive, order.id]);

  if (isAssigned) return <AssignedOrder order={order} />;
  if (isActive) return <Skeleton />;
  return <Unavailable />;
}

function AssignedOrder({ order }: { order: Order }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const now = useNow();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Header orderNumber={order.orderNumber} />
      <ScrollView contentContainerStyle={styles.content}>
        <PickupBanner order={order} now={now} />
        <RoutePreview order={order} />
        <StopsCard order={order} />
        <CargoCard order={order} />
        <ClientCard order={order} />
        <EarningsCard order={order} />
      </ScrollView>
      <AcceptBar order={order} />
    </View>
  );
}

function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

function Header({ orderNumber }: { orderNumber: string }): React.JSX.Element {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={goBack}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}
      >
        <Svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 24 24"
          fill="none"
        >
          <Path
            d={BACK_ARROW_PATH}
            stroke={colors.text}
            strokeWidth={ICON_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Pressable>
      <View style={styles.titles}>
        <Text style={styles.kicker}>Assigned order</Text>
        <Text style={styles.number}>{orderNumber}</Text>
      </View>
      <View style={styles.back} />
    </View>
  );
}

function Unavailable(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.message, { paddingTop: insets.top + spacing.xl }]}>
      <Text accessibilityRole="header" style={styles.messageText}>
        {UNAVAILABLE}
      </Text>
      <FormButton
        label="Back to Home"
        variant="primary"
        onPress={() => router.replace("/")}
      />
    </View>
  );
}

function LoadError({ onRetry }: { onRetry: () => void }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.message, { paddingTop: insets.top + spacing.xl }]}>
      <Text accessibilityLiveRegion="polite" style={styles.messageText}>
        {LOAD_ERROR}
      </Text>
      <FormButton label="Try again" variant="primary" onPress={onRetry} />
      <FormButton label="Back" onPress={goBack} />
    </View>
  );
}

function Skeleton(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading the order"
      style={[
        styles.screen,
        styles.content,
        { paddingTop: insets.top + spacing.xl },
      ]}
    >
      {SKELETON_BLOCKS.map((height) => (
        <View key={height} style={[styles.skeleton, { height }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.lg, padding: spacing.xl },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  back: {
    width: TOUCH_TARGET_MIN,
    height: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
  },
  pressed: { opacity: 0.6 },
  titles: { alignItems: "center" },
  kicker: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  number: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  message: {
    flex: 1,
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },
  messageText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  skeleton: { borderRadius: radius.xl, backgroundColor: colors.border },
});
