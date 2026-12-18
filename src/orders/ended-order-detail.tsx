import { Image, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { formatMelbourneDateTime, formatMelbourneTime } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";
import { Text } from "@/ui/text";

import {
  CargoCard,
  ClientCard,
  EarningsCard,
  StopsCard,
} from "./order-detail-sections";
import { OrderHeader } from "./order-header";
import { statusLabelOf } from "./order-status-label";
import type { Order, OrderEvent } from "./types";

const PHOTO_HEIGHT = 200;
const SIGNATURE_HEIGHT = 120;

// Un registro por paso del viaje: la hora más reciente en que llegó a él.
function tripTimesOf(order: Order): { label: string; time: string }[] {
  const latest = new Map<string, string>();
  const events: readonly OrderEvent[] = order.events ?? [];
  for (const event of events) {
    if (event.toStatus === null || event.toStatus === "CANCELLED") continue;
    const seen = latest.get(event.toStatus);
    if (seen === undefined || event.createdAt > seen) {
      latest.set(event.toStatus, event.createdAt);
    }
  }
  if (!latest.has("ACCEPTED") && order.acceptedAt != null) {
    latest.set("ACCEPTED", order.acceptedAt);
  }
  if (!latest.has("DELIVERED") && order.deliveredAt != null) {
    latest.set("DELIVERED", order.deliveredAt);
  }
  return [...latest.entries()]
    .sort(([, a], [, b]) => a.localeCompare(b))
    .map(([status, at]) => ({
      label: statusLabelOf(status),
      time: formatMelbourneTime(at),
    }));
}

function StatusCard({ order }: { order: Order }): React.JSX.Element {
  const isCancelled = order.status === "CANCELLED";
  const look = isCancelled ? semantic.danger : semantic.success;
  const reason = order.cancellationReason;
  return (
    <View
      style={[
        styles.status,
        { backgroundColor: look.background, borderColor: look.accent },
      ]}
    >
      <Text style={[styles.statusTitle, { color: look.text }]}>
        {statusLabelOf(order.status)}
      </Text>
      {!isCancelled && order.deliveredAt != null && (
        <Text style={[styles.statusDetail, { color: look.text }]}>
          {`Delivered at ${formatMelbourneTime(order.deliveredAt)}`}
        </Text>
      )}
      {isCancelled && (
        <Text style={[styles.statusDetail, { color: look.text }]}>
          {reason
            ? `Cancelled by the office: ${reason}`
            : "Cancelled by the office"}
        </Text>
      )}
    </View>
  );
}

function TripTimesCard({ order }: { order: Order }): React.JSX.Element | null {
  const rows = tripTimesOf(order);
  if (rows.length === 0) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Trip times</Text>
      {rows.map((row) => (
        <View key={row.label} style={styles.row}>
          <Text style={styles.text}>{row.label}</Text>
          <Text style={styles.value}>{row.time}</Text>
        </View>
      ))}
    </View>
  );
}

function PodCard({ order }: { order: Order }): React.JSX.Element | null {
  const pod = order.pod;
  if (pod === null || pod === undefined) return null;
  const receiver = pod.signedByRole
    ? `${pod.signedByName} (${pod.signedByRole})`
    : pod.signedByName;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Proof of delivery</Text>
      <Image
        accessibilityLabel="Delivery photo"
        source={{ uri: pod.photoUrl }}
        resizeMode="cover"
        style={styles.photo}
      />
      <Image
        accessibilityLabel="Receiver signature"
        source={{ uri: pod.signatureUrl }}
        resizeMode="contain"
        style={styles.signature}
      />
      <Text style={styles.text}>{`Received by ${receiver}`}</Text>
      <Text
        style={styles.muted}
      >{`Signed ${formatMelbourneDateTime(pod.signedAt)}`}</Text>
      {pod.notes ? <Text style={styles.text}>{pod.notes}</Text> : null}
    </View>
  );
}

// El detalle de solo lectura de una orden entregada o cancelada: las mismas
// tarjetas de la orden asignada, sin ningún botón que avance la orden.
export function EndedOrderDetail({
  order,
}: {
  order: Order;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <OrderHeader
        kicker={statusLabelOf(order.status)}
        orderNumber={order.orderNumber}
      />
      <ScrollView
        testID="ended-order-scroll"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + spacing.xl },
        ]}
      >
        <StatusCard order={order} />
        <StopsCard order={order} showNavigate={false} />
        <CargoCard order={order} />
        <ClientCard order={order} />
        <EarningsCard order={order} />
        {order.status === "DELIVERED" && <TripTimesCard order={order} />}
        {order.status === "DELIVERED" && <PodCard order={order} />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.lg, padding: spacing.xl },
  status: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  statusTitle: { fontFamily: fontFamily.bold, fontSize: fontSize.lead },
  statusDetail: { fontFamily: fontFamily.regular, fontSize: fontSize.body },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  row: { flexDirection: "row", justifyContent: "space-between" },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
  },
  value: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  muted: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  photo: {
    height: PHOTO_HEIGHT,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  signature: {
    height: SIGNATURE_HEIGHT,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
