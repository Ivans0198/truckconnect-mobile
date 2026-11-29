import { onlineManager } from "@tanstack/react-query";
import { addNetworkStateListener, getNetworkStateAsync } from "expo-network";
import type { NetworkState } from "expo-network";

// isInternetReachable puede venir sin definir mientras el sistema lo averigua:
// ahí se confía en isConnected.
function isOnline(state: NetworkState): boolean {
  return state.isConnected === true && state.isInternetReachable !== false;
}

// React Native no tiene navigator.onLine: sin esto Query no pausa ni
// reintenta al volver la red. Devuelve la función que desconecta.
export function connectNetworkState(): () => void {
  let active = true;
  void getNetworkStateAsync().then((state) => {
    if (active) onlineManager.setOnline(isOnline(state));
  });
  const subscription = addNetworkStateListener((state) =>
    onlineManager.setOnline(isOnline(state)),
  );
  return () => {
    active = false;
    subscription.remove();
  };
}
