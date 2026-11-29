import { router } from "expo-router";
import { useEffect } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useNow } from "@/fatigue/use-now";
import { colors, spacing } from "@/theme/tokens";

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
import { OrderHeader } from "./order-header";
import { LoadError, Skeleton, Unavailable } from "./order-states";
import { RoutePreview } from "./route-preview";
import type { Order } from "./types";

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
