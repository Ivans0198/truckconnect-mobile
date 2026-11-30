import { useLocalSearchParams } from "expo-router";

import { PodSignatureScreen } from "@/pod/signature-screen";

export default function PodSignatureRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PodSignatureScreen orderId={id} />;
}
