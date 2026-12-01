import { api } from "@/api/client";
import { classifyResult } from "@/offline/drain";
import {
  isUploadError,
  uploadWithPresignedUrl,
  UploadError,
  type UploadTarget,
} from "@/uploads/presigned-upload";

import type { IncidentBody, IncidentSendResult, QueuedEvidence } from "./types";

type IncidentToSend = {
  body: Omit<IncidentBody, "evidence">;
  files: QueuedEvidence[];
};

type SendOptions = {
  // Se llama con cada clave apenas su archivo sube, para que un reintento no
  // lo suba otra vez.
  onKey?: (index: number, key: string) => void;
};

type Rejection = { status: number; message: string };

const HTTP_TOO_MANY_REQUESTS = 429;
const FALLBACK_MESSAGE = "The report was not accepted.";

// `ApiErrorDto.message` puede ser un texto o una lista.
function messageOf(error: unknown): string {
  const message =
    typeof error === "object" && error !== null && "message" in error
      ? (error as { message: unknown }).message
      : undefined;
  if (Array.isArray(message)) return message.join(". ");
  return typeof message === "string" && message !== ""
    ? message
    : FALLBACK_MESSAGE;
}

// Pide la URL prefirmada de un archivo. Un 4xx que no se arregla reintentando
// se avisa por `rejection`: `uploadWithPresignedUrl` solo conoce tipos de
// fallo, no códigos ni mensajes.
function urlRequester(
  file: QueuedEvidence,
  rejection: { current: Rejection | null },
): (fileSizeBytes: number) => Promise<UploadTarget> {
  return async (fileSizeBytes) => {
    const { data, error, response } = await api.POST("/incidents/upload-url", {
      body: { mimeType: file.mimeType, fileSizeBytes },
    });
    if (data) return data;
    const { status } = response;
    if (classifyResult({ kind: "response", status }) === "rejected") {
      rejection.current = { status, message: messageOf(error) };
      throw new UploadError({ stage: "request-url", kind: "rejected" });
    }
    throw new UploadError({
      stage: "request-url",
      kind: status === HTTP_TOO_MANY_REQUESTS ? "rate-limited" : "server",
    });
  };
}

type Uploaded = {
  files: QueuedEvidence[];
  failure: IncidentSendResult | null;
};

// Sube lo que falta, en orden. Un fallo devuelve los archivos con las claves
// ya obtenidas.
async function uploadMissingFiles(
  incident: IncidentToSend,
  options: SendOptions,
): Promise<Uploaded> {
  const files = [...incident.files];
  for (const [index, file] of files.entries()) {
    if (file.fileKey !== null) continue;
    const rejection: { current: Rejection | null } = { current: null };
    try {
      const { fileKey } = await uploadWithPresignedUrl({
        file,
        requestUrl: urlRequester(file, rejection),
      });
      files[index] = { ...file, fileKey };
      options.onKey?.(index, fileKey);
    } catch (error) {
      // Un archivo que falta del disco no se arregla reintentando: sube con su
      // ruta en el mensaje.
      if (!isUploadError(error)) throw error;
      // Solo un 4xx del back al pedir la URL es un rechazo del reporte; un PUT
      // que la tienda rechaza dos veces es un fallo del archivo, que se
      // reintenta.
      if (error.kind !== "rejected" || rejection.current === null) {
        return { files, failure: { kind: "retry", files } };
      }
      return { files, failure: { kind: "rejected", ...rejection.current } };
    }
  }
  return { files, failure: null };
}

// Sube la evidencia que falta y registra el reporte (research R3). Devuelve
// cada fallo del back o de la red como resultado; solo lanza si un archivo no
// está en el disco.
export async function sendIncident(
  incident: IncidentToSend,
  options: SendOptions = {},
): Promise<IncidentSendResult> {
  const { files, failure } = await uploadMissingFiles(incident, options);
  if (failure !== null) return failure;
  const evidence = files.map(({ fileKey, mimeType, sizeBytes }) => {
    if (fileKey === null) {
      throw new Error("An incident file is missing its key");
    }
    return { fileKey, fileMimeType: mimeType, fileSizeBytes: sizeBytes };
  });
  let response;
  try {
    response = await api.POST("/incidents", {
      body: {
        ...incident.body,
        ...(evidence.length === 0 ? {} : { evidence }),
      },
    });
  } catch {
    // Un fetch que lanza no llegó al servidor: se lee como falta de red.
    return { kind: "retry", files };
  }
  if (response.data) return { kind: "done", incident: response.data };
  const { status } = response.response;
  return classifyResult({ kind: "response", status }) === "rejected"
    ? { kind: "rejected", status, message: messageOf(response.error) }
    : { kind: "retry", files };
}
