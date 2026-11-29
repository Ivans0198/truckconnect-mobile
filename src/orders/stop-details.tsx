import { Pressable, StyleSheet, Text, View } from "react-native";

import { formatTimeWindow } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { callContact } from "./open-links";
import type { Order } from "./types";

type StopName = "pickup" | "delivery";
type StopDetailsProps = {
  order: Order;
  stop: StopName;
  // El detalle de una orden asignada pone la ventana en el título de la
  // parada y la marca de tail-lift una sola vez, en la carga.
  showWindow?: boolean;
  showTailLift?: boolean;
};

type Stop = {
  window: string | null;
  address: string;
  place: string;
  contactName: string | null;
  contactPhone: string | null;
  instructions: string | null;
};

function stopOf(order: Order, stop: StopName): Stop {
  if (stop === "pickup") {
    return {
      window: formatTimeWindow(order.pickupWindowStart, order.pickupWindowEnd),
      address: order.pickupAddress,
      place: `${order.pickupSuburb} ${order.pickupPostcode}`,
      contactName: order.pickupContactName ?? null,
      contactPhone: order.pickupContactPhone ?? null,
      instructions: order.pickupInstructions ?? null,
    };
  }
  const { deliveryWindowStart: start, deliveryWindowEnd: end } = order;
  return {
    window:
      start !== null && start !== undefined && end !== null && end !== undefined
        ? formatTimeWindow(start, end)
        : null,
    address: order.deliveryAddress,
    place: `${order.deliverySuburb} ${order.deliveryPostcode}`,
    contactName: order.deliveryContactName ?? null,
    contactPhone: order.deliveryContactPhone ?? null,
    instructions: order.deliveryInstructions ?? null,
  };
}

export function stopWindowOf(order: Order, stop: StopName): string | null {
  return stopOf(order, stop).window;
}

// Una parada de la orden: ventana, dirección, contacto e instrucciones. Cada
// fila opcional que viene en null simplemente no se dibuja.
export function StopDetails({
  order,
  stop,
  showWindow = true,
  showTailLift = true,
}: StopDetailsProps): React.JSX.Element {
  const details = stopOf(order, stop);
  const contactLabel = details.contactName ?? details.contactPhone;
  return (
    <View style={styles.container}>
      {showWindow && details.window !== null && (
        <Text style={styles.window}>{details.window}</Text>
      )}
      <Text style={styles.address}>{details.address}</Text>
      <Text style={styles.text}>{details.place}</Text>
      {details.contactName !== null && (
        <Text style={styles.text}>{details.contactName}</Text>
      )}
      {details.contactPhone !== null && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Call ${contactLabel}`}
          onPress={() => void callContact(details.contactPhone as string)}
          style={styles.callButton}
        >
          <Text style={styles.callText}>{details.contactPhone}</Text>
        </Pressable>
      )}
      {details.instructions !== null && (
        <Text style={styles.note}>{details.instructions}</Text>
      )}
      {showTailLift && order.requiresTailLift && (
        <Text style={styles.tailLift}>Tail-lift required</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.sm },
  window: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  address: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
  },
  note: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
  },
  tailLift: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  callButton: {
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  callText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
});
