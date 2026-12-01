import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { createFileStorage } from "@/offline/file-storage";

import type { QueuedAction } from "@/offline/types";
import type { Order } from "@/orders/types";

import {
  POD_DRAFTS_FILE_NAME,
  POD_REJECTED_DRAFT_RETENTION_DAYS,
} from "./constants";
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
  // Reemplaza el borrador de la orden por el de un POD que volvió de la cola.
  putDraft: (draft: PodDraft) => void;
  // La orden volvió a AT_DELIVERY y el conductor retomó: el borrador ya no vence.
  keepDraft: (order: PodOrder) => void;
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
      putDraft: (draft) =>
        set((s) => ({ drafts: { ...s.drafts, [draftKeyOf(draft)]: draft } })),
      keepDraft: (order) =>
        set((s) => {
          const draft = s.drafts[draftKeyOf(order)];
          return draft === undefined || draft.expiresAt === null
            ? s
            : updateDraft(s, order, { expiresAt: null });
        }),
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

const DAY_MS = 86_400_000;

// Cuándo vence el borrador de un POD rechazado: nunca si la orden sigue en
// AT_DELIVERY (el conductor puede enviarlo de nuevo); a los 7 días si no, o si
// no se pudo leer la orden.
export function expiryOf(order: Order | null, now: number): string | null {
  if (order?.status === "AT_DELIVERY") return null;
  return new Date(
    now + POD_REJECTED_DRAFT_RETENTION_DAYS * DAY_MS,
  ).toISOString();
}

// Un borrador que se rechazó con red y la orden fuera de AT_DELIVERY (US3,
// escenario 8) también vence.
export function expireDraft(order: PodOrder, now = Date.now()): void {
  usePodDraftStore.setState((s) =>
    updateDraft(s, order, { expiresAt: expiryOf(null, now) }),
  );
}

// Un POD que sale de la cola sin registrarse vuelve a ser el borrador de su
// orden, en el paso 3 y con todo cargado. Las claves de subida se descartan: al
// reintentar se sube de nuevo (FR-028).
export function restoreRejectedPod(
  action: Extract<QueuedAction, { kind: "pod" }>,
  order: Order | null,
  now = Date.now(),
): void {
  usePodDraftStore.getState().putDraft({
    driverId: action.driverId,
    orderId: action.orderId,
    step: "confirm",
    photo: action.files.photo,
    signature: action.files.signature,
    receiverName: action.receiver.name,
    receiverRole: action.receiver.role ?? "",
    notes: action.notes ?? "",
    expiresAt: expiryOf(order, now),
  });
}

// Borra los borradores vencidos con su carpeta. Si una carpeta no se puede
// borrar, el borrador se queda y se intenta de nuevo la próxima vez.
export async function purgeExpiredDrafts(now: number): Promise<void> {
  const expired = Object.values(usePodDraftStore.getState().drafts).filter(
    (draft) => draft.expiresAt !== null && Date.parse(draft.expiresAt) <= now,
  );
  for (const draft of expired) {
    try {
      await discardDraft(draft);
    } catch (cause) {
      console.error("An expired POD draft could not be deleted", cause);
    }
  }
}

// Los borradores se leen del archivo antes de montar las pestañas.
export function usePodDraftsHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => usePodDraftStore.persist.onFinishHydration(onChange),
    () => usePodDraftStore.persist.hasHydrated(),
  );
}
