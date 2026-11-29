import { router } from "expo-router";
import { useEffect } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { describeActionError } from "./action-error";
import { useAdvanceOrder, type AdvanceResult } from "./advance-order";
import { tripStepOf, type TripStep } from "./lifecycle";
import { NextStepButton } from "./next-step-button";
import { openNavigation, callContact } from "./open-links";
import { OrderHeader } from "./order-header";
import {
  LoadError,
  MessageScreen,
  Skeleton,
  Unavailable,
} from "./order-states";
import { OrderUnavailableError, useOrder, useOrderEta } from "./queries";
import { StopDetails } from "./stop-details";
import { TripFatigue } from "./trip-fatigue";
import { TripProgress } from "./trip-progress";
import { TripStatusCard } from "./trip-status-card";
import type { Order, OrderStatus } from "./types";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

// El aviso de una orden cancelada se lee antes de volver a Home.
export const CANCELLED_NOTICE_MS = 3000;
const NOT_UPDATED_TEXT = "The order was not updated.";
const COMPLETE_DELIVERY_LABEL = "Complete delivery";

// Solo mientras va hacia una parada hay ETA que mostrar.
const ETA_STATUSES: readonly OrderStatus[] = ["EN_ROUTE_PICKUP", "IN_TRANSIT"];

type ActiveOrderScreenProps = { orderId: string };

export function ActiveOrderScreen({
  orderId,
}: ActiveOrderScreenProps): React.JSX.Element {
  const order = useOrder(orderId);

  if (order.isError) {
    return order.error instanceof OrderUnavailableError ? (
      <Unavailable />
    ) : (
      <LoadError onRetry={() => void order.refetch()} />
    );
  }
  if (!order.data) return <Skeleton />;
  return <ActiveOrderBody order={order.data} />;
}

// Una orden asignada se acepta en su detalle; una en curso se trabaja aquí; el
// resto (entregada, cancelada) ya no tiene paso que dar.
function ActiveOrderBody({ order }: { order: Order }): React.JSX.Element {
  const step = tripStepOf(order.status);
  const isAssigned = order.status === "ASSIGNED";

  useEffect(() => {
    if (isAssigned) router.replace(`/orders/${order.id}`);
  }, [isAssigned, order.id]);

  if (step !== null) return <TripScreen order={order} step={step} />;
  if (isAssigned) return <Skeleton />;
  return <EndedOrder order={order} />;
}

function EndedOrder({ order }: { order: Order }): React.JSX.Element {
  const isCancelled = order.status === "CANCELLED";

  useEffect(() => {
    if (!isCancelled) return undefined;
    const timer = setTimeout(() => router.replace("/"), CANCELLED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [isCancelled]);

  if (isCancelled) {
    return (
      <MessageScreen
        isAnnounced
        message={
          order.cancellationReason
            ? `This order was cancelled: ${order.cancellationReason}`
            : "This order was cancelled"
        }
      />
    );
  }
  if (order.status === "DELIVERED") {
    return <MessageScreen message="This order was delivered" />;
  }
  return <Unavailable />;
}

function failureText(result: AdvanceResult | undefined): string | null {
  if (result?.kind !== "failed") return null;
  return describeActionError(result.error, NOT_UPDATED_TEXT);
}

function TripScreen({
  order,
  step,
}: {
  order: Order;
  step: TripStep;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const eta = useOrderEta(order.id, ETA_STATUSES.includes(order.status));
  const advance = useAdvanceOrder(order);
  const isPod = step.nextAction.kind === "pod";
  const failure = failureText(advance.result);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <OrderHeader kicker="Active order" orderNumber={order.orderNumber} />
      <ScrollView
        testID="active-order-scroll"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <TripStatusCard
          statusLabel={step.label}
          destination={destinationOf(order, step)}
          eta={eta.data ?? null}
        />
        {failure !== null && (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {failure}
          </Text>
        )}
        <NextStepButton
          label={isPod ? COMPLETE_DELIVERY_LABEL : step.nextAction.label}
          isBusy={advance.isPending}
          onPress={() =>
            isPod ? router.push(`/orders/${order.id}/pod`) : advance.advance()
          }
        />
        <StopSection order={order} step={step} />
        <TripProgress
          status={order.status}
          events={order.events ?? []}
          acceptedAt={order.acceptedAt}
        />
        <TripFatigue />
      </ScrollView>
    </View>
  );
}

function destinationOf(order: Order, step: TripStep): string {
  return step.stop === "pickup" ? order.pickupAddress : order.deliveryAddress;
}

// La parada que toca: navegar, sus datos y llamar al contacto.
function StopSection({
  order,
  step,
}: {
  order: Order;
  step: TripStep;
}): React.JSX.Element {
  const isPickup = step.stop === "pickup";
  const target = isPickup
    ? { lat: order.pickupLat, lng: order.pickupLng }
    : { lat: order.deliveryLat, lng: order.deliveryLng };
  const phone = isPickup
    ? order.pickupContactPhone
    : order.deliveryContactPhone;
  return (
    <>
      <ActionButton
        label={isPickup ? "Navigate to pickup" : "Navigate to delivery"}
        onPress={() => void openNavigation(target)}
      />
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.kicker}>
          {isPickup ? "Pick up at" : "Drop off at"}
        </Text>
        <StopDetails
          order={order}
          stop={step.stop}
          showCall={false}
          highlightNotes
        />
        {phone ? (
          <ActionButton
            label="Call site contact"
            onPress={() => void callContact(phone)}
          />
        ) : null}
      </View>
    </>
  );
}

function ActionButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.md, padding: spacing.xl },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  kicker: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  action: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
  actionText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  error: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: semantic.danger.background,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
