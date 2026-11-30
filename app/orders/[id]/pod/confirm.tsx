import { useLocalSearchParams } from "expo-router";

import { PodConfirmScreen } from "@/pod/confirm-screen";

export default function PodConfirmRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PodConfirmScreen orderId={id} />;
}
