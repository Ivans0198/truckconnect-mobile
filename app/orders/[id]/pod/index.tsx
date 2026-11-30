import { useLocalSearchParams } from "expo-router";

import { PodEntry } from "@/pod/pod-entry";

export default function PodEntryRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PodEntry orderId={id} />;
}
