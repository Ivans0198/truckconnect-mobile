import { useQueryClient } from "@tanstack/react-query";
import { router, useIsFocused } from "expo-router";
import { useEffect } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useCurrentAccount } from "@/auth/use-current-account";
import { addEvidence } from "@/evidence/add-evidence";
import { EVIDENCE_REQUIRED_MESSAGE } from "@/evidence/constants";
import { EvidenceCard } from "@/evidence/evidence-card";
import { EvidenceList } from "@/evidence/evidence-list";
import { EvidencePicker } from "@/evidence/evidence-picker";
import { useEvidence } from "@/evidence/use-evidence";
import { ReportIncidentButton } from "@/incidents/report-incident-button";
import { applyPendingChanges, type PendingStep } from "@/offline/pending";
import { usePendingActions, useQueueNotices } from "@/offline/queue-store";
import { noticeKeyOf, type QueueNotice } from "@/offline/types";

import { LocationNotice } from "@/tracking/location-notice";
import { LocationRationale } from "@/tracking/location-rationale";
import { useBackgroundPermission } from "@/tracking/use-background-permission";
import { TrackingStrip } from "@/tracking/tracking-strip";
import { useTrackingState } from "@/tracking/tracking-state";

import { ActiveStopCard } from "./active-stop-card";
import { FileNotices } from "./file-notices";
import { CargoSummary } from "./cargo-summary";
import { CargoCard } from "./order-detail-sections";
import { useAdvanceOrder } from "./advance-order";
import {
  isArrivalStatus,
  isAtSite,
  siteOf,
  tripStepOf,
  type TripStep,
} from "./lifecycle";
import { NextStepButton } from "./next-step-button";
import {
  SkipLocationCheckNotice,
  useSkipLocationCheck,
} from "./skip-location-check";
import { useArrivalGate } from "./use-arrival-gate";
import { OrderHeader } from "./order-header";
import { PendingSyncBadge } from "@/ui/states/pending-sync-badge";
import { QueueNoticeBanner } from "./queue-notice-banner";
import {
  MessageScreen,
  OrderLoadError,
  OrderSkeleton,
  Unavailable,
  UnknownStatus,
} from "./order-states";
import { isKnownStatus } from "./order-status-label";
import {
  ORDERS_IN_PROGRESS_KEY,
  ORDERS_TODAY_KEY,
  OrderUnavailableError,
  orderViewState,
  useOrder,
  useOrderEta,
} from "./queries";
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
} from "@/theme/tokens";

// El aviso de una orden cancelada se lee antes de volver a Home.
export const CANCELLED_NOTICE_MS = 3000;
const COMPLETE_DELIVERY_LABEL = "Complete delivery";

// Solo mientras va hacia una parada hay ETA que mostrar.
const ETA_STATUSES: readonly OrderStatus[] = ["EN_ROUTE_PICKUP", "IN_TRANSIT"];

// Cada aviso de rechazo recibe un número la primera vez que se ve: el control
// de siguiente paso se remonta con él y vuelve a "Swipe to confirm" en vez de
// quedarse en "Done" de un cambio que el back no guardó.
const noticeIds = new WeakMap<object, number>();
let lastNoticeId = 0;
function noticeIdOf(notice: QueueNotice): string {
  let id = noticeIds.get(notice);
  if (id === undefined) {
    lastNoticeId += 1;
    id = lastNoticeId;
    noticeIds.set(notice, id);
  }
  return `rejected-${id}`;
}

type ActiveOrderScreenProps = { orderId: string };

export function ActiveOrderScreen({
  orderId,
}: ActiveOrderScreenProps): React.JSX.Element {
  const order = useOrder(orderId);
  const state = orderViewState(order);

  if (state.status === "error") {
    return state.failure instanceof OrderUnavailableError ? (
      <Unavailable notice={<RejectionNotice orderId={orderId} />} />
    ) : (
      <OrderLoadError
        failure={state.failure}
        onRetry={() => void order.refetch({ cancelRefetch: false })}
      />
    );
  }
  if (state.status !== "ready") return <OrderSkeleton />;
  return <ActiveOrderBody order={state.data} />;
}

// El aviso de un cambio que el back rechazó sale de la cola y se lee aquí, sea
// cual sea el estado real de la orden.
function RejectionNotice({
  orderId,
}: {
  orderId: string;
}): React.JSX.Element | null {
  const { notices, dismiss } = useQueueNotices();
  // El del paso y los de archivos van aparte: uno no tapa al otro.
  const notice = stepNoticeOf(notices, orderId);
  return (
    <>
      {notice === undefined ? null : (
        <QueueNoticeBanner
          notice={notice}
          onDismiss={() => dismiss(noticeKeyOf(notice))}
        />
      )}
      <FileNotices orderId={orderId} />
    </>
  );
}

// Solo el aviso de un paso de su orden: uno `incident` no es de esta pantalla.
function stepNoticeOf(
  notices: readonly QueueNotice[],
  orderId: string,
): QueueNotice | undefined {
  return notices.find(
    (candidate) =>
      candidate.subject === "order" &&
      candidate.orderId === orderId &&
      candidate.filesDriverId === undefined,
  );
}

// Una orden asignada se acepta en su detalle; una en curso se trabaja aquí; el
// resto (entregada, cancelada) ya no tiene paso que dar.
function ActiveOrderBody({
  order: serverOrder,
}: {
  order: Order;
}): React.JSX.Element {
  const driverId = useCurrentAccount().data?.id;
  const pending = usePendingActions(driverId);
  // El estado local: el último paso que el conductor dio, lo haya recibido el
  // back o no.
  const view = applyPendingChanges(serverOrder, pending);
  const { hasPendingSync, pendingSteps, ...order } = view;
  const step = tripStepOf(order.status);
  const isAssigned = order.status === "ASSIGNED";

  useEffect(() => {
    if (isAssigned) router.replace(`/orders/${order.id}`);
  }, [isAssigned, order.id]);

  return (
    <>
      {step !== null ? (
        <TripScreen
          driverId={driverId}
          order={order}
          step={step}
          pendingSteps={hasPendingSync ? pendingSteps : []}
        />
      ) : isAssigned ? (
        <OrderSkeleton />
      ) : (
        <EndedOrder order={order} />
      )}
    </>
  );
}

function EndedOrder({ order }: { order: Order }): React.JSX.Element {
  const isCancelled = order.status === "CANCELLED";
  const isFocused = useIsFocused();
  const client = useQueryClient();

  // La lista de órdenes en curso es la que enciende el seguimiento: sin
  // volver a pedirla, el GPS seguiría con la orden ya cancelada.
  useEffect(() => {
    if (!isCancelled) return;
    void client.invalidateQueries({ queryKey: ORDERS_IN_PROGRESS_KEY });
    void client.invalidateQueries({ queryKey: ORDERS_TODAY_KEY });
  }, [isCancelled, client]);

  // La cuenta corre solo con la pantalla a la vista: con otra encima,
  // `replace` se llevaría esa otra, y el conductor no habría leído el aviso.
  useEffect(() => {
    if (!isCancelled || !isFocused) return undefined;
    const timer = setTimeout(() => router.replace("/"), CANCELLED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [isCancelled, isFocused]);

  if (isCancelled) {
    return (
      <MessageScreen
        isAnnounced
        detailsOrderId={order.id}
        notice={<RejectionNotice orderId={order.id} />}
        message={cancelledMessageOf(order)}
      />
    );
  }
  if (order.status === "DELIVERED") {
    return (
      <MessageScreen
        detailsOrderId={order.id}
        notice={<RejectionNotice orderId={order.id} />}
        message="This order was delivered"
      />
    );
  }
  const notice = <RejectionNotice orderId={order.id} />;
  return isKnownStatus(order.status) ? (
    <Unavailable notice={notice} />
  ) : (
    <UnknownStatus notice={notice} />
  );
}

function cancelledMessageOf(order: Order): string {
  const message = `${order.orderNumber} was cancelled by the office`;
  return order.cancellationReason
    ? `${message}: ${order.cancellationReason}`
    : message;
}

function TripScreen({
  driverId,
  order,
  step,
  pendingSteps,
}: {
  driverId: string | undefined;
  order: Order;
  step: TripStep;
  pendingSteps: readonly PendingStep[];
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const isOnTheWay = ETA_STATUSES.includes(order.status);
  // Con pasos sin enviar, el back calcularía el ETA de un tramo anterior.
  const eta = useOrderEta(order.id, {
    stop: step.stop,
    enabled: isOnTheWay && pendingSteps.length === 0,
  });
  const isArrived = isAtSite(order.status);
  const advance = useAdvanceOrder(order);
  const { nextAction } = step;
  const isArrivalNext =
    nextAction.kind === "advance" && isArrivalStatus(nextAction.to);
  const gate = useArrivalGate(isArrivalNext ? siteOf(order, step.stop) : null);
  const skipLocationCheck = useSkipLocationCheck();
  const isPod = step.nextAction.kind === "pod";
  const isTracking =
    useTrackingState((state) => state.orderNumber) === order.orderNumber;
  const permission = useBackgroundPermission();
  const isLocationOff =
    permission === "denied" || permission === "undetermined";
  // La foto o el documento de la carga: en la recogida, obligatorio para
  // salir hacia la entrega.
  const isAtPickup = step.stop === "pickup" && isArrived;
  const evidence = useEvidence({
    driverId,
    orderId: order.id,
    stage: "PICKUP",
    enabled: isAtPickup,
  });
  const needsEvidence =
    order.status === "LOADING" && evidence.items.length === 0;
  const evidenceReason =
    needsEvidence && !evidence.isLoading ? EVIDENCE_REQUIRED_MESSAGE : null;
  const { notices } = useQueueNotices();
  const rejection = stepNoticeOf(notices, order.id);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {isTracking && <TrackingStrip orderNumber={order.orderNumber} />}
      <OrderHeader kicker="Active order" orderNumber={order.orderNumber} />
      <CargoSummary order={order} />
      <ScrollView
        testID="active-order-scroll"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <RejectionNotice orderId={order.id} />
        {skipLocationCheck && <SkipLocationCheckNotice />}
        {gate.needsPermission ? (
          <LocationRationale onContinue={gate.askPermission} />
        ) : (
          isLocationOff && <LocationNotice />
        )}
        <TripStatusCard
          statusLabel={step.label}
          destination={destinationOf(order, step)}
          siteStop={isArrived ? step.stop : null}
          // Una consulta apagada conserva su último dato: fuera del camino no
          // se pinta.
          eta={isOnTheWay ? (eta.data ?? null) : null}
        />
        {pendingSteps.length > 0 && (
          <PendingSyncBadge count={pendingSteps.length} />
        )}
        {advance.failure !== null && (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {advance.failure}
          </Text>
        )}
        <NextStepButton
          key={rejection === undefined ? "idle" : noticeIdOf(rejection)}
          label={isPod ? COMPLETE_DELIVERY_LABEL : step.nextAction.label}
          isDisabled={gate.isBlocked || needsEvidence}
          disabledReason={gate.reason ?? evidenceReason}
          onPress={() =>
            isPod
              ? router.push(`/orders/${order.id}/pod`)
              : advance.advance(gate.position)
          }
        />
        {isAtPickup && driverId !== undefined && (
          <EvidenceCard title="Pickup evidence">
            <EvidenceList evidence={evidence} />
            <EvidencePicker
              onPick={(file) =>
                addEvidence({
                  driverId,
                  orderId: order.id,
                  stage: "PICKUP",
                  file,
                })
              }
            />
          </EvidenceCard>
        )}
        <ActiveStopCard
          order={order}
          stop={step.stop}
          // Ya en el sitio no hay a dónde navegar.
          hasNavigation={!isArrived}
        />
        <CargoCard order={order} />
        <ReportIncidentButton orderId={order.id} />
        <TripProgress
          status={order.status}
          events={order.events ?? []}
          acceptedAt={order.acceptedAt}
          pendingSteps={pendingSteps}
        />
        <TripFatigue />
      </ScrollView>
    </View>
  );
}

function destinationOf(order: Order, step: TripStep): string {
  return step.stop === "pickup" ? order.pickupAddress : order.deliveryAddress;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.md, padding: spacing.xl },
  error: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: semantic.danger.background,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
