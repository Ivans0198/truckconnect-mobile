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
          response.status === 429 ? "rate-limited" : "server",
          response.status,
        );
      }
    },
    onSuccess: (_data, evidenceId) =>
      client.setQueryData<Evidence[]>(evidenceKey(orderId), (rows = []) =>
        rows.filter((row) => row.id !== evidenceId),
      ),
  });

  const sent: EvidenceItem[] = (list.data ?? [])
    .filter((row) => row.stage === stage)
    .map((row) => ({
      key: row.id,
      mimeType: row.fileMimeType,
      uri: row.downloadUrl,
      isPending: false,
      remove: () => removal.mutate(row.id),
    }));
  const queued: EvidenceItem[] = pending.flatMap((action) =>
    action.kind === "evidence" &&
    action.orderId === orderId &&
    action.stage === stage
      ? [
          {
            key: action.id,
            mimeType: action.file.mimeType,
            uri: action.file.uri,
            isPending: true,
            remove: () => {
              useQueueStore.getState().remove([action.id]);
              discardEvidenceFile(action.file.uri);
            },
          },
        ]
      : [],
  );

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
