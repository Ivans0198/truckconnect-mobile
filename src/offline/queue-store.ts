import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { queueStorage } from "./queue-storage";
import type { QueuedAction, QueuedPayload, QueueNotice } from "./types";

type QueueState = {
  actions: QueuedAction[];
  notices: QueueNotice[];
};

type QueueMutations = {
  add: (action: QueuedAction) => void;
  remove: (ids: readonly string[]) => void;
  recordAttempt: (ids: readonly string[]) => void;
  addNotice: (notice: QueueNotice) => void;
  dismissNotice: (orderId: string) => void;
};

// Todo cambio devuelve listas nuevas: nada del estado se muta.
export const useQueueStore = create<QueueState & QueueMutations>()(
  persist(
    (set) => ({
      actions: [],
      notices: [],
      add: (action) => set((s) => ({ actions: [...s.actions, action] })),
      remove: (ids) =>
        set((s) => ({
          actions: s.actions.filter((action) => !ids.includes(action.id)),
        })),
      recordAttempt: (ids) =>
        set((s) => ({
          actions: s.actions.map((action) =>
            ids.includes(action.id)
              ? { ...action, attempts: action.attempts + 1 }
              : action,
          ),
        })),
      addNotice: (notice) =>
        set((s) => ({
          notices: [
            ...s.notices.filter((n) => n.orderId !== notice.orderId),
            notice,
          ],
        })),
      dismissNotice: (orderId) =>
        set((s) => ({
          notices: s.notices.filter((n) => n.orderId !== orderId),
        })),
    }),
    {
      name: "offline-queue",
      storage: createJSONStorage(() => queueStorage),
      // Los avisos viven hasta que el conductor los lee, no más allá.
      partialize: (state) => ({ actions: state.actions }),
    },
  ),
);

function newActionId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Encola el cambio en el teléfono. Los disparadores del drenado (hook) ven
// el cambio en el store y mandan si hay red.
export function enqueue(payload: QueuedPayload, driverId: string): QueuedAction {
  const action: QueuedAction = {
    ...payload,
    id: newActionId(),
    driverId,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  useQueueStore.getState().add(action);
  return action;
}

// La cola se lee del archivo antes de montar las pestañas (contrato, regla 6).
export function useQueueHydrated(): boolean {
  const [isHydrated, setIsHydrated] = useState(
    useQueueStore.persist.hasHydrated(),
  );
  useEffect(() => {
    if (useQueueStore.persist.hasHydrated()) {
      setIsHydrated(true);
      return undefined;
    }
    return useQueueStore.persist.onFinishHydration(() => setIsHydrated(true));
  }, []);
  return isHydrated;
}

export function usePendingActions(driverId: string | undefined): QueuedAction[] {
  const actions = useQueueStore((s) => s.actions);
  return driverId === undefined
    ? []
    : actions.filter((action) => action.driverId === driverId);
}

export function usePendingCount(driverId: string | undefined): number {
  return usePendingActions(driverId).length;
}

export function useQueueNotices(): {
  notices: QueueNotice[];
  dismiss: (orderId: string) => void;
} {
  const notices = useQueueStore((s) => s.notices);
  const dismiss = useQueueStore((s) => s.dismissNotice);
  return { notices, dismiss };
}
