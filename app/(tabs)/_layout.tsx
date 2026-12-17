import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useComplianceAttention } from "@/compliance/queries";
import { useIncidentDraftPurge } from "@/incidents/use-incident-draft-purge";
import { useOrderNotificationSync } from "@/notifications/order-sync";
import { useQueueDrain } from "@/offline/use-queue-drain";
import { TabBar } from "@/navigation/tab-bar";
import { usePurgeExpiredDrafts } from "@/pod/use-purge-expired-drafts";
import { colors } from "@/theme/tokens";
import { useTrackingSync } from "@/tracking/use-tracking-sync";

// El valor no se dibuja: la barra propia solo mira si hay badge y pone el punto.
const ATTENTION_BADGE = "!";

export default function TabsLayout(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  // La cola manda lo pendiente mientras el conductor está dentro de la app.
  useQueueDrain();
  // El seguimiento corre mientras haya una orden en curso, no por pantalla.
  useTrackingSync();
  // Una asignación o una cancelación de la oficina refresca las órdenes, sea
  // cual sea la pantalla abierta.
  useOrderNotificationSync();
  // Un POD rechazado que nadie retomó en 7 días se borra del teléfono.
  usePurgeExpiredDrafts();
  // Lo mismo para un incidente rechazado: vence a los días configurados.
  useIncidentDraftPurge();
  const needsAttention = (useComplianceAttention()?.attentionCount ?? 0) > 0;

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // Una sola vez para todas las pestañas: ninguna pantalla tiene que
        // acordarse de la barra de estado. El color es el de los encabezados
        // (surface), para que la franja se lea como parte de ellos.
        sceneStyle: { paddingTop: insets.top, backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen name="(home)" options={{ title: "Home" }} />
      <Tabs.Screen name="fatigue" options={{ title: "Fatigue" }} />
      <Tabs.Screen
        name="docs"
        options={{
          title: "Docs",
          tabBarBadge: needsAttention ? ATTENTION_BADGE : undefined,
        }}
      />
      <Tabs.Screen name="profile" options={{ title: "Profile" }} />
    </Tabs>
  );
}
