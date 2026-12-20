import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import { ApiFailure, failureFromThrown } from "@/api/api-failure";
import { usePendingActions, useQueueStore } from "@/offline/queue-store";

import { discardEvidenceFile } from "./evidence-files";
import { evidenceKey, useEvidenceList } from "./queries";
import type { Evidence, EvidenceMimeType, EvidenceStage } from "./types";

export type EvidenceItem = {
  key: string;
  mimeType: string | EvidenceMimeType;
  uri: string;
  isPending: boolean;
  remove: () => void;
};

export type EvidenceState = {
  items: EvidenceItem[];
  isLoading: boolean;
  failure: ApiFailure | null;
  retry: () => void;
  removeError: string | null;
};

const REMOVE_FAILED: Record<string, string> = {
  offline: "No connection. The file was not removed.",
  "rate-limited": "Too many attempts. The file was not removed, try again.",
};
const REMOVE_FALLBACK = "The file was not removed. Try again.";
const HTTP_NOT_FOUND = 404;
const HTTP_TOO_MANY_REQUESTS = 429;

// Lo que ya está en el back y, detrás, lo que sigue en la cola del teléfono.
export function useEvidence({
  driverId,
  orderId,
  stage,
  enabled,
}: {
  driverId: string | undefined;
  orderId: string;
  stage: EvidenceStage;
  // Solo en la parada de la etapa hay lista que pedir.
  enabled: boolean;
}): EvidenceState {
  const client = useQueryClient();
  const list = useEvidenceList(orderId, { enabled });
  const pending = usePendingActions(driverId);

  const removal = useMutation({
    // Sin red no queda esperando en silencio: falla y lo dice.
    networkMode: "always",
    mutationFn: async (evidenceId: string) => {
      let response: Response;
      try {
        ({ response } = await api.DELETE("/orders/{id}/evidence/{evidenceId}", {
          params: { path: { id: orderId, evidenceId } },
        }));
      } catch (error) {
        throw failureFromThrown(error);
      }
      if (!response.ok && response.status !== HTTP_NOT_FOUND) {
        throw new ApiFailure(
          response.status === HTTP_TOO_MANY_REQUESTS
            ? "rate-limited"
            : "server",
          response.status,
        );
      }
    },
    onSuccess: (_data, evidenceId) =>
      client.setQueryData<Evidence[]>(evidenceKey(orderId), (rows = []) =>
        rows.filter((row) => row.id !== evidenceId),
      ),
  });

  const own = pending.flatMap((action) =>
    action.kind === "evidence" &&
    action.orderId === orderId &&
    action.stage === stage
      ? [action]
      : [],
  );
  // Quitados que el back quizá ya tiene: no se muestran mientras se borran.
  const removedKeys = own.flatMap((action) =>
    action.isRemoved ? [action.fileKey] : [],
  );

  const sent: EvidenceItem[] = (list.data ?? [])
    .filter((row) => row.stage === stage && !removedKeys.includes(row.fileKey))
    .map((row) => ({
      key: row.id,
      mimeType: row.fileMimeType,
      uri: row.downloadUrl,
      isPending: false,
      remove: () => removal.mutate(row.id),
    }));
  const queued: EvidenceItem[] = own
    .filter((action) => !action.isRemoved)
    .map((action) => ({
      key: action.id,
      mimeType: action.file.mimeType,
      uri: action.file.uri,
      isPending: true,
      // Sin clave todavía no se registró nada: sale de la cola sin más.
      remove: () => {
        if (action.fileKey !== null) {
          useQueueStore.getState().patch(action.id, { isRemoved: true });
          return;
        }
        useQueueStore.getState().remove([action.id]);
        discardEvidenceFile(action.file.uri);
      },
    }));

  return {
    items: [...sent, ...queued],
    isLoading: list.data === undefined && list.isFetching,
    failure:
      list.data === undefined && list.error !== null
        ? failureFromThrown(list.error)
        : null,
    retry: () => void list.refetch(),
    removeError:
      removal.error instanceof ApiFailure
        ? (REMOVE_FAILED[removal.error.kind] ?? REMOVE_FALLBACK)
        : null,
  };
}
