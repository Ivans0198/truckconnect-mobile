import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/inter";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { connectAppFocus } from "@/api/app-focus";
import { connectNetworkState } from "@/api/network";
import { queryClient } from "@/api/query-client";
import { restoreSession } from "@/auth/restore-session";
import { useSessionStore } from "@/auth/session-store";
import { DemoBadge } from "@/demo/demo-badge";
import { useIncidentDraftsHydrated } from "@/incidents/draft-store";
import { useQueueHydrated } from "@/offline/queue-store";
import { usePodDraftsHydrated } from "@/pod/draft-store";

// La splash sigue a la vista hasta tener fuentes y saber si hay sesión: así el
// conductor con sesión guardada nunca ve un destello del login.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout(): React.JSX.Element | null {
  const isSignedIn = useSessionStore((s) => s.session.status === "signedIn");
  const isRestoring = useSessionStore((s) => s.session.status === "restoring");
  const isQueueReady = useQueueHydrated();
  const areDraftsReady = usePodDraftsHydrated();
  const areIncidentDraftsReady = useIncidentDraftsHydrated();
  // Inter viaja dentro de la app: nada de CDN, que en un dock sin señal no carga.
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  // La cola y los borradores del POD y de incidentes se leen del archivo antes de montar las
  // pestañas.
  const isReady =
    (fontsLoaded || fontError) &&
    !isRestoring &&
    isQueueReady &&
    areDraftsReady &&
    areIncidentDraftsReady;

  useEffect(() => {
    // Solo la primera vez: si la sesión ya se resolvió, no hay nada que leer.
    if (useSessionStore.getState().session.status === "restoring") {
      void restoreSession();
    }
  }, []);

  useEffect(() => connectAppFocus(), []);

  useEffect(() => connectNetworkState(), []);

  useEffect(() => {
    if (isReady) void SplashScreen.hideAsync();
  }, [isReady]);

  if (!isReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={isSignedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="documents/new"
              options={{ presentation: "modal" }}
            />
            <Stack.Screen name="incidents/new" />
            <Stack.Screen name="incidents/index" />
            <Stack.Screen name="incidents/[id]" />
            <Stack.Screen name="notifications" />
            <Stack.Screen name="orders/past" />
            <Stack.Screen name="orders/[id]/index" />
            <Stack.Screen
              name="orders/[id]/reject"
              options={{ presentation: "modal" }}
            />
            <Stack.Screen name="orders/[id]/pod" />
          </Stack.Protected>
          <Stack.Protected guard={!isSignedIn}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
        </Stack>
        <DemoBadge />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
