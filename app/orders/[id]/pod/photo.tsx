import { useLocalSearchParams } from "expo-router";

import { PodPhotoScreen } from "@/pod/photo-screen";

export default function PodPhotoRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PodPhotoScreen orderId={id} />;
}
