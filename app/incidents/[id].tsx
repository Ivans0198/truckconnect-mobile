import { useLocalSearchParams } from "expo-router";

import { IncidentDetailScreen } from "@/incidents/incident-detail-screen";

export default function IncidentDetailRoute(): React.JSX.Element {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <IncidentDetailScreen incidentId={id} />;
}
