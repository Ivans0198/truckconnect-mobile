import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import { formatAuPhone } from "@/format/phone";
import { formatTimeWindow } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { callContact } from "./open-links";
import type { Order } from "./types";

// Heroicons "phone", como el del perfil.
const PHONE_ICON =
  "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z";
const PHONE_SIZE = 20;

type StopName = "pickup" | "delivery";
type StopDetailsProps = {
  order: Order;
  stop: StopName;
  // El detalle de una orden asignada pone la ventana en el título de la
  // parada y la marca de tail-lift una sola vez, en la carga.
  showWindow?: boolean;
  showTailLift?: boolean;
  // Una acción de la parada (Navigate) que comparte fila con el teléfono, para
  // que dos áreas táctiles de 60 px no dejen un hueco entre una y otra.
  action?: ReactNode;
};

export type Stop = {
  window: string | null;
  address: string;
  place: string;
  contactName: string | null;
  contactPhone: string | null;
  instructions: string | null;
};

export function stopOf(order: Order, stop: StopName): Stop {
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
  action,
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
        <Text style={styles.text}>{`Contact: ${details.contactName}`}</Text>
      )}
      {details.contactPhone !== null || action ? (
        <View style={styles.actions}>
          {details.contactPhone !== null && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Call ${contactLabel}`}
              onPress={() => void callContact(details.contactPhone as string)}
              style={styles.callButton}
            >
              <Svg width={PHONE_SIZE} height={PHONE_SIZE} viewBox="0 0 24 24">
                <Path
                  d={PHONE_ICON}
                  fill="none"
                  stroke={colors.primary}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
              <Text style={styles.callText}>
                {formatAuPhone(details.contactPhone)}
              </Text>
            </Pressable>
          )}
          {action}
        </View>
      ) : null}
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
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: spacing.lg,
  },
  callButton: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  callText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.primary,
    textDecorationLine: "underline",
  },
});
