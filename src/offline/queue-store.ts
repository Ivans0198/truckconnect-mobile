import { useMemo, useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { EvidencePayload } from "@/evidence/types";
import type { PodPayload } from "@/pod/types";

import { createFileStorage } from "./file-storage";
import { afterFailedAttempt } from "./occurred-at";
import {
  noticeKeyOf,
  type IncidentPayload,
  type QueuedAction,
  type QueuedPayload,
  type QueueNotice,
} from "./types";

const QUEUE_FILE_NAME = "offline-queue.json";

type QueueState = {
  actions: QueuedAction[];
  notices: QueueNotice[];
};

type QueueMutations = {
  add: (action: QueuedAction) => void;
  remove: (ids: readonly string[]) => void;
  // Cambia un elemento sin mutarlo (las claves de subida de un POD, de un
  // incidente o de una evidencia).
  patch: (
    id: string,
    changes:
      Partial<PodPayload> | Partial<IncidentPayload> | Partial<EvidencePayload>,
  ) => void;
  recordAttempt: (
    ids: readonly string[],
    failure?: { offline: boolean },
  ) => void;
  addNotice: (notice: QueueNotice) => void;
  dismissNotice: (key: string) => void;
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
      patch: (id, changes) =>
        set((s) => ({
          actions: s.actions.map((action) =>
            action.id === id
              ? ({ ...action, ...changes } as QueuedAction)
              : action,
          ),
        })),
      recordAttempt: (ids, failure = { offline: false }) =>
        set((s) => ({
          actions: afterFailedAttempt(s.actions, ids, failure),
        })),
      addNotice: (notice) =>
        set((s) => ({
          notices: [
            ...s.notices.filter((n) => noticeKeyOf(n) !== noticeKeyOf(notice)),
            notice,
          ],
        })),
      dismissNotice: (key) =>
        set((s) => ({
          notices: s.notices.filter((n) => noticeKeyOf(n) !== key),
        })),
    }),
    {
      name: "offline-queue",
      storage: createJSONStorage(() => createFileStorage(QUEUE_FILE_NAME)),
      // Los avisos viven hasta que el conductor los lee, no más allá. Los de
      // archivos se guardan: de una orden entregada no queda otra señal.
      partialize: (state) => ({
        actions: state.actions,
        notices: state.notices.filter(
          (notice) =>
            notice.subject === "order" && notice.filesDriverId !== undefined,
        ),
      }),
    },
  ),
);

function newActionId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Encola el cambio en el teléfono. Los disparadores del drenado (hook) ven
// el cambio en el store y mandan si hay red.
export function enqueue(
  payload: QueuedPayload,
  driverId: string,
): QueuedAction {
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
  return useSyncExternalStore(
    (onChange) => useQueueStore.persist.onFinishHydration(onChange),
    () => useQueueStore.persist.hasHydrated(),
  );
}

export function usePendingActions(
  driverId: string | undefined,
): QueuedAction[] {
  const actions = useQueueStore((s) => s.actions);
  return useMemo(
    () =>
      driverId === undefined
        ? []
        : actions.filter((action) => action.driverId === driverId),
    [actions, driverId],
  );
}

export function usePendingCount(driverId: string | undefined): number {
  return usePendingActions(driverId).length;
}

export function useQueueNotices(): {
  notices: QueueNotice[];
  dismiss: (key: string) => void;
} {
  const notices = useQueueStore((s) => s.notices);
  const dismiss = useQueueStore((s) => s.dismissNotice);
  return { notices, dismiss };
}
