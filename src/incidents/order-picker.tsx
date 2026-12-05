import { StyleSheet, View } from "react-native";

import type { Order } from "@/orders/types";

import { Text } from "@/ui/text";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { ChoiceField, type Choice } from "./choice-field";

export const NO_ORDER_ID = "no-order";
const NO_ORDER_TEXT = "No order";
const FALLBACK_ORDER_TEXT = "Selected order";

const NO_ORDER_CHOICE: Choice = { id: NO_ORDER_ID, label: NO_ORDER_TEXT };

function choiceOf(order: Order): Choice {
  return {
    id: order.id,
    label: order.orderNumber,
    detail: `${order.pickupSuburb} to ${order.deliverySuburb}`,
  };
}

type OrderPickerProps = {
  // Las órdenes de hoy; vacío si no cargan: queda solo "No order".
  todayOrders: readonly Order[];
  // Para nombrar una orden elegida que no es de hoy (la orden en curso).
  knownOrders: readonly Order[];
  selectedId: string | null;
  onSelect: (orderId: string | null) => void;
  // Un incidente iniciado desde una orden es de esa orden: solo se muestra.
  isLocked?: boolean;
};

export function OrderPicker({
  todayOrders,
  knownOrders,
  selectedId,
  onSelect,
  isLocked = false,
}: OrderPickerProps): React.JSX.Element {
  const selected =
    selectedId === null
      ? undefined
      : [...todayOrders, ...knownOrders].find(
          (order) => order.id === selectedId,
        );
  const valueText =
    selectedId === null
      ? NO_ORDER_TEXT
      : (selected?.orderNumber ?? FALLBACK_ORDER_TEXT);
  if (isLocked) {
    const route =
      selected === undefined
        ? undefined
        : `${selected.pickupSuburb} to ${selected.deliverySuburb}`;
    return (
      <View
        testID="incident-order"
        accessible
        accessibilityLabel="Order"
        accessibilityValue={{ text: valueText }}
        style={styles.locked}
      >
        <Text style={styles.value}>{valueText}</Text>
        {route === undefined ? null : <Text style={styles.route}>{route}</Text>}
      </View>
    );
  }
  return (
    <ChoiceField
      label="Order"
      testID="incident-order"
      valueText={valueText}
      choices={[...todayOrders.map(choiceOf), NO_ORDER_CHOICE]}
      selectedId={selectedId ?? NO_ORDER_ID}
      onSelect={(id) => onSelect(id === NO_ORDER_ID ? null : id)}
    />
  );
}

const styles = StyleSheet.create({
  locked: {
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  value: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  route: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
});
