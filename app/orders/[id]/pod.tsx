import { useLocalSearchParams } from "expo-router";

import { PodPlaceholder } from "@/orders/pod-placeholder";

export default function PodRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PodPlaceholder orderId={id} />;
}
