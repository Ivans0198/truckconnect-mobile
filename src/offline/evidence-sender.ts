import type { QueryClient } from "@tanstack/react-query";

import { ApiFailure, failureFromThrown } from "@/api/api-failure";
import { api } from "@/api/client";
import { STAGE_STATUSES } from "@/evidence/constants";
import { discardEvidenceFile } from "@/evidence/evidence-files";
import { evidenceKey, fetchEvidence } from "@/evidence/queries";
import type { Evidence } from "@/evidence/types";
import { fetchOrder, OrderUnavailableError, orderKey } from "@/orders/queries";
import type { Order } from "@/orders/types";
import {
  isUploadError,
  uploadWithPresignedUrl,
  UploadError,
} from "@/uploads/presigned-upload";
import { readFile } from "@/uploads/read-file";

import { classifyResult } from "./drain";
import { useQueueStore } from "./queue-store";
import type { QueuedAction, SendResult, Sender } from "./types";

type EvidenceAction = Extract<QueuedAction, { kind: "evidence" }>;
type Rejection = { status: number; message: string | null };

const HTTP_CONFLICT = 409;
const HTTP_NOT_FOUND = 404;

// Lo que el back respondió y no se arregla reintentando.
class Rejected extends Error {
  constructor(readonly rejection: Rejection) {
    super(`The evidence was rejected with ${rejection.status}`);
  }
}

function isStillQueued(action: EvidenceAction): boolean {
  return useQueueStore
    .getState()
    .actions.some((candidate) => candidate.id === action.id);
}

function messageOf(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("message" in error)) {
    return null;
  }
  const { message } = error;
  if (Array.isArray(message)) return message.join(". ");
  return typeof message === "string" && message !== "" ? message : null;
}

// Un 4xx definitivo lanza `Rejected`; lo demás, un fallo que se reintenta.
function failureOf(status: number, error: unknown): Error {
  if (classifyResult({ kind: "response", status }) === "rejected") {
    return new Rejected({ status, message: messageOf(error) });
  }
  return new UploadError({ stage: "register", kind: "server" });
}

async function upload(action: EvidenceAction): Promise<string> {
  // `uploadWithPresignedUrl` envuelve lo que lanza `requestUrl`: el rechazo
  // del back se guarda aparte.
  let rejection: Error | null = null;
  try {
    const { fileKey } = await uploadWithPresignedUrl({
      file: action.file,
      requestUrl: async (fileSizeBytes) => {
        const { data, error, response } = await api.POST(
          "/orders/{id}/evidence/upload-url",
          {
            params: { path: { id: action.orderId } },
            body: {
              stage: action.stage,
              mimeType: action.file.mimeType,
              fileSizeBytes,
            },
          },
        );
        if (data) return data;
        rejection = failureOf(response.status, error);
        throw rejection;
      },
    });
    return fileKey;
  } catch (error) {
    throw rejection ?? error;
  }
}

async function register(
  action: EvidenceAction,
  fileKey: string,
): Promise<Evidence> {
  const { data, error, response } = await api.POST("/orders/{id}/evidence", {
    params: { path: { id: action.orderId } },
    body: {
      stage: action.stage,
      fileKey,
      fileMimeType: action.file.mimeType,
      fileSizeBytes: action.file.sizeBytes,
    },
  });
  if (data) return data;
  throw failureOf(response.status, error);
}

// Con la clave ya guardada hubo un intento anterior: si la respuesta se
// perdió, el back ya tiene el archivo y no se registra otra vez.
async function send(action: EvidenceAction): Promise<Evidence | null> {
  if (action.fileKey !== null) {
    const stored = await fetchEvidence(action.orderId);
    const found = stored.find((row) => row.fileKey === action.fileKey);
    if (found !== undefined) return found;
  }
  const fileKey = action.fileKey ?? (await upload(action));
  useQueueStore.getState().patch(action.id, { fileKey });
  // El conductor pudo quitarlo mientras subía.
  if (!isStillQueued(action)) return null;
  return register(action, fileKey);
}

// Quitado por el conductor: se borra del back, y hasta que no responda el
// cambio sigue en la cola.
async function deleteRow(
  action: EvidenceAction,
  queryClient: QueryClient,
  row: Evidence,
): Promise<SendResult> {
  const { error, response } = await api.DELETE(
    "/orders/{id}/evidence/{evidenceId}",
    { params: { path: { id: action.orderId, evidenceId: row.id } } },
  );
  if (!response.ok && response.status !== HTTP_NOT_FOUND) {
    throw failureOf(response.status, error);
  }
  discardEvidenceFile(action.file.uri);
  queryClient.setQueryData<Evidence[]>(evidenceKey(action.orderId), (rows) =>
    rows?.filter((candidate) => candidate.id !== row.id),
  );
  return { kind: "done" };
}

async function removeFromBack(
  action: EvidenceAction,
  queryClient: QueryClient,
): Promise<SendResult> {
  if (action.fileKey !== null) {
    const stored = await fetchEvidence(action.orderId);
    const row = stored.find(
      (candidate) => candidate.fileKey === action.fileKey,
    );
    if (row !== undefined) return deleteRow(action, queryClient, row);
  }
  discardEvidenceFile(action.file.uri);
  return { kind: "done" };
}

function isRemoved(action: EvidenceAction): boolean {
  return useQueueStore
    .getState()
    .actions.some(
      (candidate) =>
        candidate.id === action.id &&
        candidate.kind === "evidence" &&
        candidate.isRemoved === true,
    );
}

// La fila entra a la lista antes de salir de la cola: entre una y otra la
// pantalla no puede quedarse sin el archivo.
async function finish(
  action: EvidenceAction,
  queryClient: QueryClient,
  row: Evidence,
): Promise<SendResult> {
  const key = evidenceKey(action.orderId);
  if (isRemoved(action)) return deleteRow(action, queryClient, row);
  await queryClient.cancelQueries({ queryKey: key });
  queryClient.setQueryData<Evidence[]>(key, (rows = []) => [
    ...rows.filter((candidate) => candidate.id !== row.id),
    row,
  ]);
  discardEvidenceFile(action.file.uri);
  return { kind: "done" };
}

function textOf(action: EvidenceAction, reason: string | null): string {
  if (isRemoved(action)) {
    return "a photo or document you removed could not be deleted. It is still with the order.";
  }
  const stage = action.stage === "PICKUP" ? "pickup" : "delivery";
  const detail = reason === null ? "" : ` ${reason}`;
  return `a ${stage} photo or document was not accepted and was not sent.${detail}`;
}

function reject(
  action: EvidenceAction,
  order: Order | null,
  orderNumber: string,
  reason: string | null,
): SendResult {
  discardEvidenceFile(action.file.uri);
  return {
    kind: "rejected",
    onlyThis: true,
    order,
    notice: {
      subject: "order",
      orderId: action.orderId,
      orderNumber,
      filesDriverId: action.driverId,
      message: `Order ${orderNumber}: ${textOf(action, reason)}`,
    },
  };
}

// El aviso necesita el número de la orden; y un 409 solo es definitivo si la
// orden ya salió de la parada (también lo da un cambio simultáneo).
async function resolveRejection(
  action: EvidenceAction,
  queryClient: QueryClient,
  { status, message }: Rejection,
): Promise<SendResult> {
  let order: Order;
  try {
    order = await fetchOrder(action.orderId);
  } catch (error) {
    if (error instanceof OrderUnavailableError) {
      return reject(action, null, action.orderId, message);
    }
    return { kind: "retry" };
  }
  queryClient.setQueryData(orderKey(action.orderId), order);
  if (
    status === HTTP_CONFLICT &&
    STAGE_STATUSES[action.stage].includes(order.status)
  ) {
    return { kind: "retry" };
  }
  return reject(action, order, order.orderNumber, message);
}

// Un fetch que lanza no llegó al servidor: se lee como falta de red (con
// `failureFromThrown`, no con `instanceof TypeError`, que depende del entorno).
function retryFor(error: unknown): SendResult {
  const kind = isUploadError(error)
    ? error.kind
    : failureFromThrown(error).kind;
  return kind === "offline"
    ? { kind: "retry", offline: true }
    : { kind: "retry" };
}

async function isOnThisPhone(action: EvidenceAction): Promise<boolean> {
  if (action.fileKey !== null) return true;
  try {
    await readFile(action.file.uri);
    return true;
  } catch (error) {
    console.error(`The queued file ${action.id} is missing`, error);
    return false;
  }
}

// Sender de `kind: "evidence"`. Un rechazo saca de la cola solo ese archivo:
// los pasos de la orden que van detrás los decide el back.
export function createEvidenceSender(
  queryClient: QueryClient,
): Sender<"evidence"> {
  return async (queued) => {
    const stored = useQueueStore
      .getState()
      .actions.find((candidate) => candidate.id === queued.id);
    if (stored?.kind !== "evidence") return { kind: "done" };
    // Un archivo que no está en el teléfono no se arregla reintentando, y
    // dejarlo trabaría la salida de la orden.
    if (!stored.isRemoved && !(await isOnThisPhone(stored))) {
      return resolveRejection(stored, queryClient, {
        status: 0,
        message: "The file is no longer on this phone.",
      });
    }
    try {
      if (stored.isRemoved) {
        return await removeFromBack(stored, queryClient);
      }
      const row = await send(stored);
      return row === null
        ? { kind: "done" }
        : await finish(stored, queryClient, row);
    } catch (error) {
      if (error instanceof Rejected) {
        return resolveRejection(stored, queryClient, error.rejection);
      }
      // La lista que ya no deja leerse (403, 404) no cambia reintentando.
      return error instanceof ApiFailure && !error.isRetryable
        ? resolveRejection(stored, queryClient, {
            status: error.status ?? 0,
            message: null,
          })
        : retryFor(error);
    }
  };
}
