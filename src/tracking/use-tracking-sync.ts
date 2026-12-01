import { useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";

import { useCurrentAccount } from "@/auth/use-current-account";
import { applyPendingChanges } from "@/offline/pending";
import { usePendingActions } from "@/offline/queue-store";
import { isInProgress } from "@/orders/lifecycle";
import { useInProgressOrders } from "@/orders/queries";

import { startTracking, stopTracking, isTrackingRunning } from "./tracking";
import { useTrackingState } from "./tracking-state";

// Un solo lugar decide si el seguimiento debe correr, a partir de las órdenes
// reales (research R9): con una orden en curso arranca (o se reanuda al
// reabrir la app), sin ninguna para. `startTracking` no hace nada sin permiso.
export function useTrackingSync(): void {
  const serverOrders = useInProgressOrders().data;
  const pending = usePendingActions(useCurrentAccount().data?.id);
  // Con un POD en la cola la orden ya está entregada para el conductor: el
  // seguimiento se detiene sin esperar al back.
  const orders = useMemo(
    () => serverOrders?.map((order) => applyPendingChanges(order, pending)),
    [serverOrders, pending],
  );
  const trackedNumber = useTrackingState((state) => state.orderNumber);
  // Al volver al frente se vuelve a intentar: pudo darse el permiso en ajustes.
  const [foregrounds, setForegrounds] = useState(0);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active") setForegrounds((count) => count + 1);
    });
    return () => subscription.remove();
  }, []);

  // ACCEPTED todavía no salió hacia el pickup: "Accept & Start" lo lleva a
  // EN_ROUTE_PICKUP enseguida.
  const active = orders?.find(
    (order) => isInProgress(order.status) && order.status !== "ACCEPTED",
  );
  const activeId = active?.id;
  const activeNumber = active?.orderNumber;

  useEffect(() => {
    if (orders === undefined) return;
    let isCurrent = true;
    void (async () => {
      const isRunning = await isTrackingRunning();
      if (!isCurrent) return;
      if (activeId === undefined || activeNumber === undefined) {
        if (isRunning || trackedNumber !== null) await stopTracking();
        return;
      }
      if (!isRunning || trackedNumber !== activeNumber) {
        await startTracking({ id: activeId, orderNumber: activeNumber });
      }
    })();
    return () => {
      isCurrent = false;
    };
  }, [orders, activeId, activeNumber, trackedNumber, foregrounds]);
}
