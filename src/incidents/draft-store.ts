import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { createFileStorage } from "@/offline/file-storage";
import { useQueueStore } from "@/offline/queue-store";
import { noticeKeyOf, type QueuedAction } from "@/offline/types";

import { INCIDENT_DRAFT_RETENTION_DAYS } from "./config";
import { INCIDENT_DRAFTS_FILE_NAME } from "./constants";
import { DAY_MS, isExpired } from "./draft-expiry";
import { discardIncidentFiles } from "./incident-files";
import type { RejectedIncidentDraft } from "./types";

type IncidentAction = Extract<QueuedAction, { kind: "incident" }>;

type DraftState = {
  drafts: Record<string, RejectedIncidentDraft>;
  // El borrador abierto en el formulario. Es de la sesión: no se persiste.
  openDraftId: string | null;
};

type DraftMutations = {
  putDraft: (draft: RejectedIncidentDraft) => void;
  // Quita el borrador sin tocar sus archivos (pasan a la cola).
  removeDraft: (id: string) => void;
  setOpenDraft: (id: string | null) => void;
};

// Todo cambio devuelve objetos nuevos: nada del estado se muta. Los borradores
// son del teléfono, no de la sesión: el logout no los borra.
export const useIncidentDraftStore = create<DraftState & DraftMutations>()(
  persist(
    (set) => ({
      drafts: {},
      openDraftId: null,
      putDraft: (draft) =>
        set((s) => ({ drafts: { ...s.drafts, [draft.id]: draft } })),
      removeDraft: (id) =>
        set((s) => {
          const { [id]: _removed, ...rest } = s.drafts;
          return { drafts: rest };
        }),
      setOpenDraft: (id) => set({ openDraftId: id }),
    }),
    {
      name: "incident-drafts",
      storage: createJSONStorage(() =>
        createFileStorage(INCIDENT_DRAFTS_FILE_NAME),
      ),
      partialize: (state) => ({ drafts: state.drafts }),
    },
  ),
);

// Descartar el borrador: se borra la carpeta primero, para que un error de
// disco deje el borrador a la vista y se pueda reintentar.
export async function discardDraft(id: string): Promise<void> {
  const draft = useIncidentDraftStore.getState().drafts[id];
  if (draft === undefined) return;
  await discardIncidentFiles({ driverId: draft.driverId, reportId: id });
  settleDraft(id);
}

// El borrador ya no hace falta (se envió, se encoló o se descartó): sale con
// su aviso. Sus archivos son asunto de quien lo llama.
export function settleDraft(id: string): void {
  useIncidentDraftStore.getState().removeDraft(id);
  useQueueStore
    .getState()
    .dismissNotice(
      noticeKeyOf({ subject: "incident", draftId: id, message: "" }),
    );
}

// Un reporte que sale de la cola sin registrarse vuelve a ser un borrador, con
// todo cargado. Las claves de subida se descartan: al reintentar se sube de
// nuevo (research R6). `expiresAt` se fija aquí y ya no cambia (R15).
export function restoreRejectedIncident(
  action: IncidentAction,
  message: string,
  now = Date.now(),
): void {
  const { body } = action;
  useIncidentDraftStore.getState().putDraft({
    id: action.id,
    driverId: action.driverId,
    form: {
      title: body.title,
      reason: body.reason,
      reasonOther: body.reasonOther ?? "",
      description: body.description,
      orderId: action.orderId,
    },
    evidence: action.files.map(({ fileKey: _key, ...file }) => file),
    rejectedAt: new Date(now).toISOString(),
    expiresAt: new Date(
      now + INCIDENT_DRAFT_RETENTION_DAYS * DAY_MS,
    ).toISOString(),
    message,
  });
}

// Borra los borradores vencidos con su carpeta y su aviso, menos el abierto en
// el formulario. Si una carpeta no se puede borrar, el borrador se queda y se
// intenta de nuevo la próxima vez.
export async function purgeExpiredIncidentDrafts(
  now: number,
  { keep }: { keep: string | null },
): Promise<void> {
  const expired = Object.values(useIncidentDraftStore.getState().drafts).filter(
    (draft) => draft.id !== keep && isExpired(draft, now),
  );
  for (const draft of expired) {
    try {
      await discardDraft(draft.id);
    } catch (cause) {
      console.error("An expired incident draft could not be deleted", cause);
    }
  }
}

// Los borradores se leen del archivo antes de montar las pestañas.
export function useIncidentDraftsHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useIncidentDraftStore.persist.onFinishHydration(onChange),
    () => useIncidentDraftStore.persist.hasHydrated(),
  );
}
