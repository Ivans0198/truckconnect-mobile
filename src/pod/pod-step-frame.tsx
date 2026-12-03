import { StyleSheet, View } from "react-native";

import type { OrderWithPending } from "@/offline/pending";
import {
  OrderLoadError,
  OrderSkeleton,
  Unavailable,
} from "@/orders/order-states";
import { colors } from "@/theme/tokens";

import { PodHeader } from "./pod-header";
import { usePodOrder } from "./use-pod-order";
import type { PodTone } from "./step-indicator";
import type { PodStep } from "./types";

type StepContext = { driverId: string; order: OrderWithPending };

type PodStepFrameProps = {
  orderId: string;
  step: PodStep;
  tone?: PodTone;
  // Un paso que necesita al conductor recibe una función; el resto, nodos.
  children: React.ReactNode | ((context: StepContext) => React.ReactNode);
};

// Lo común de los tres pasos: la carga y el error de la orden, y el
// encabezado con su indicador. El contenido de cada paso va dentro.
export function PodStepFrame({
  orderId,
  step,
  tone,
  children,
}: PodStepFrameProps): React.JSX.Element {
  const state = usePodOrder(orderId);
  if (state.kind === "loading") return <OrderSkeleton />;
  if (state.kind === "unavailable") return <Unavailable />;
  if (state.kind === "error")
    return <OrderLoadError failure={state.failure} onRetry={state.retry} />;
  return (
    <View style={styles.screen}>
      <PodHeader
        orderNumber={state.order.orderNumber}
        step={step}
        tone={tone}
        order={{ driverId: state.driverId, orderId }}
      />
      {typeof children === "function"
        ? children({ driverId: state.driverId, order: state.order })
        : children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
});
