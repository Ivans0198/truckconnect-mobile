import type { Order } from "@/orders/types";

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
};

export function OrderPicker({
  todayOrders,
  knownOrders,
  selectedId,
  onSelect,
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
