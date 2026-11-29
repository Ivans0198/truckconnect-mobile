import { useLocalSearchParams } from "expo-router";

import { OrderDetailScreen } from "@/orders/order-detail-screen";

export default function OrderDetailRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OrderDetailScreen orderId={id} />;
}
