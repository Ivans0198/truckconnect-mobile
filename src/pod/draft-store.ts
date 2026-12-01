import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { createFileStorage } from "@/offline/file-storage";

import { POD_DRAFTS_FILE_NAME } from "./constants";
import { discardPodFiles, type PodOrder } from "./pod-files";
import type { CapturedFile, PodDraft, PodStep } from "./types";

type DraftState = { drafts: Record<string, PodDraft> };

type DraftMutations = {
  createDraft: (start: PodOrder & { photo: CapturedFile }) => void;
  // "Retake" desde el paso 2: cambia la foto y deja lo demás como estaba.
  setPhoto: (order: PodOrder, photo: CapturedFile) => void;
  setStep: (order: PodOrder, step: PodStep) => void;
  setSignature: (order: PodOrder, signature: CapturedFile | null) => void;
  setReceiver: (
    order: PodOrder,
    receiver: { name: string; role: string },
  ) => void;
  setNotes: (order: PodOrder, notes: string) => void;
  removeDraft: (order: PodOrder) => void;
};

export function draftKeyOf({ driverId, orderId }: PodOrder): string {
  return `${driverId}:${orderId}`;
}

// Cambia un borrador devolviendo uno nuevo; sin borrador, no hay nada que
// cambiar.
function updateDraft(
  state: DraftState,
  order: PodOrder,
  changes: Partial<PodDraft>,
): DraftState {
  const key = draftKeyOf(order);
  const draft = state.drafts[key];
  if (draft === undefined) return state;
  return { drafts: { ...state.drafts, [key]: { ...draft, ...changes } } };
}

// Todo cambio devuelve objetos nuevos: nada del estado se muta.
export const usePodDraftStore = create<DraftState & DraftMutations>()(
  persist(
    (set) => ({
      drafts: {},
      createDraft: ({ driverId, orderId, photo }) =>
        set((s) => ({
          drafts: {
            ...s.drafts,
            [draftKeyOf({ driverId, orderId })]: {
              driverId,
              orderId,
              step: "photo",
              photo,
              signature: null,
              receiverName: "",
              receiverRole: "",
              notes: "",
              expiresAt: null,
            },
          },
        })),
      setPhoto: (order, photo) => set((s) => updateDraft(s, order, { photo })),
      setStep: (order, step) => set((s) => updateDraft(s, order, { step })),
      setSignature: (order, signature) =>
        set((s) => updateDraft(s, order, { signature })),
      setReceiver: (order, { name, role }) =>
        set((s) =>
          updateDraft(s, order, { receiverName: name, receiverRole: role }),
        ),
      setNotes: (order, notes) => set((s) => updateDraft(s, order, { notes })),
      removeDraft: (order) =>
        set((s) => {
          const { [draftKeyOf(order)]: _removed, ...rest } = s.drafts;
          return { drafts: rest };
        }),
    }),
    {
      name: "pod-drafts",
      storage: createJSONStorage(() => createFileStorage(POD_DRAFTS_FILE_NAME)),
      partialize: (state) => ({ drafts: state.drafts }),
    },
  ),
);

// Descartar el borrador: se borran los archivos primero, para que un error de
// disco deje el borrador a la vista y se pueda reintentar.
export async function discardDraft(order: PodOrder): Promise<void> {
  await discardPodFiles(order);
  usePodDraftStore.getState().removeDraft(order);
}

// Al encolar el POD los archivos pasan a la cola: se borra solo el borrador.
export function releaseDraft(order: PodOrder): void {
  usePodDraftStore.getState().removeDraft(order);
}

// Los borradores se leen del archivo antes de montar las pestañas.
export function usePodDraftsHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => usePodDraftStore.persist.onFinishHydration(onChange),
    () => usePodDraftStore.persist.hasHydrated(),
  );
}
