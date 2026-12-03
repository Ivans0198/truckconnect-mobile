import { router } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";
import { goBack } from "@/orders/order-header";
import {
  OrderLoadError,
  OrderSkeleton,
  Unavailable,
} from "@/orders/order-states";
import type { Order } from "@/orders/types";
import { colors, fontFamily, fontSize, spacing } from "@/theme/tokens";

import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { usePodOrder } from "./use-pod-order";
import type { PodStep } from "./types";

// "AT_DELIVERY" se lee "at delivery".
function statusText(status: Order["status"]): string {
  return status.toLowerCase().replaceAll("_", " ");
}

// La entrada del POD: sin borrador empieza por la foto; con borrador sigue en
// el paso guardado; con la orden fuera de AT_DELIVERY no hay nada que hacer
// y se dice por qué (FR-003).
export function PodEntry({ orderId }: { orderId: string }): React.JSX.Element {
  const state = usePodOrder(orderId);
  const driverId = state.kind === "ready" ? state.driverId : undefined;
  const isAtDelivery =
    state.kind === "ready" && state.order.status === "AT_DELIVERY";
  const savedStep = usePodDraftStore((s) =>
    driverId === undefined
      ? undefined
      : s.drafts[draftKeyOf({ driverId, orderId })]?.step,
  );
  const target: PodStep = savedStep ?? "photo";

  useEffect(() => {
    if (!isAtDelivery) return;
    // La orden volvió a AT_DELIVERY y el conductor retoma: el borrador deja de
    // vencer (FR-028).
    if (driverId !== undefined) {
      usePodDraftStore.getState().keepDraft({ driverId, orderId });
    }
    router.replace(`/orders/${orderId}/pod/${target}`);
  }, [isAtDelivery, driverId, orderId, target]);

  if (state.kind === "unavailable") return <Unavailable />;
  if (state.kind === "error")
    return <OrderLoadError failure={state.failure} onRetry={state.retry} />;
  if (state.kind === "ready" && !isAtDelivery) {
    return (
      <NotAtDelivery
        orderNumber={state.order.orderNumber}
        status={state.order.status}
      />
    );
  }
  return <OrderSkeleton />;
}

function NotAtDelivery({
  orderNumber,
  status,
}: {
  orderNumber: string;
  status: Order["status"];
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.xl }]}>
      <Text accessibilityRole="header" style={styles.title}>
        Proof of delivery
      </Text>
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        Order {orderNumber} is {statusText(status)}. Proof of delivery is only
        available when the order is at delivery.
      </Text>
      <FormButton
        label="Back to the order"
        variant="primary"
        onPress={goBack}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.lead,
    color: colors.text,
  },
});
