import { router } from "expo-router";
import { useEffect } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useNow } from "@/fatigue/use-now";
import { colors, spacing } from "@/theme/tokens";

import { AcceptBar } from "./accept-bar";
import { EndedOrderDetail } from "./ended-order-detail";
import { isInProgress } from "./lifecycle";
import {
  CargoCard,
  ClientCard,
  EarningsCard,
  PickupBanner,
  StopsCard,
} from "./order-detail-sections";
import { OrderUnavailableError, orderViewState, useOrder } from "./queries";
import { OrderHeader } from "./order-header";
import { isKnownStatus } from "./order-status-label";
import {
  OrderLoadError,
  OrderSkeleton,
  Unavailable,
  UnknownStatus,
} from "./order-states";
import { RoutePreview } from "./route-preview";
import type { Order } from "./types";

type OrderDetailScreenProps = { orderId: string };

export function OrderDetailScreen({
  orderId,
}: OrderDetailScreenProps): React.JSX.Element {
  const order = useOrder(orderId);
  const state = orderViewState(order);

  if (state.status === "error") {
    return state.failure instanceof OrderUnavailableError ? (
      <Unavailable />
    ) : (
      <OrderLoadError
        failure={state.failure}
        onRetry={() => void order.refetch({ cancelRefetch: false })}
      />
    );
  }
  if (state.status !== "ready") return <OrderSkeleton />;
  return <OrderDetailBody order={state.data} />;
}

// Lo que el detalle hace según el estado de la orden: solo una asignada se
// acepta o se rechaza aquí; una aceptada o en curso vive en la orden activa.
function OrderDetailBody({ order }: { order: Order }): React.JSX.Element {
  const isAssigned = order.status === "ASSIGNED";
  const isActive = !isAssigned && isInProgress(order.status);

  useEffect(() => {
    if (isActive) router.replace(`/active/${order.id}`);
  }, [isActive, order.id]);

  if (isAssigned) return <AssignedOrder order={order} />;
  if (isActive) return <OrderSkeleton />;
  if (order.status === "DELIVERED" || order.status === "CANCELLED") {
    return <EndedOrderDetail order={order} />;
  }
  if (!isKnownStatus(order.status)) return <UnknownStatus />;
  return <Unavailable />;
}

function AssignedOrder({ order }: { order: Order }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const now = useNow();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <OrderHeader kicker="Assigned order" orderNumber={order.orderNumber} />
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.lg, padding: spacing.xl },
});
