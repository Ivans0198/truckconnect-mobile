import { useLocalSearchParams } from "expo-router";

import { RejectOrderForm } from "@/orders/reject-order-form";

export default function RejectOrderRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RejectOrderForm orderId={id} />;
}
