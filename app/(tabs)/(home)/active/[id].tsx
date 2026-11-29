import { useLocalSearchParams } from "expo-router";

import { ActiveOrderScreen } from "@/orders/active-order-screen";

export default function ActiveOrderRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ActiveOrderScreen orderId={id} />;
}
