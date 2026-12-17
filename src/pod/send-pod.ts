import { api } from "@/api/client";
import { classifyResult } from "@/offline/drain";
import { sendWithOccurredAt } from "@/offline/occurred-at";
import {
  isUploadError,
  uploadWithPresignedUrl,
  UploadError,
  type UploadTarget,
} from "@/uploads/presigned-upload";

import type { CapturedFile, PodPayload, PodSendResult } from "./types";

type Asset = "photo" | "signature";

type SendOptions = {
  // Se llama con cada clave apenas su archivo sube, para que un reintento no
  // lo suba otra vez.
  onKey?: (asset: Asset, key: string) => void;
};

// Pide la URL prefirmada de un archivo. Un 4xx que no se arregla reintentando
// avisa su estado por `rejection`: `uploadWithPresignedUrl` solo conoce tipos
// de fallo, no códigos.
function urlRequester(
  orderId: string,
  asset: Asset,
  file: CapturedFile,
  rejection: { status: number | null },
): (fileSizeBytes: number) => Promise<UploadTarget> {
  return async (fileSizeBytes) => {
    // Un fetch que lanza no llegó al servidor, sea cual sea la clase del error.
    const { data, response } = await api
      .POST("/orders/{id}/pod/upload-url", {
        params: { path: { id: orderId } },
        body: { asset, mimeType: file.mimeType, fileSizeBytes },
      })
      .catch(() => {
        throw new UploadError({ stage: "request-url", kind: "offline" });
      });
    if (data) return data;
    const verdict = classifyResult({
      kind: "response",
      status: response.status,
    });
    if (verdict === "rejected") {
      rejection.status = response.status;
      throw new UploadError({ stage: "request-url", kind: "rejected" });
    }
    throw new UploadError({
      stage: "request-url",
      kind: response.status === 429 ? "rate-limited" : "server",
    });
  };
}

type Uploaded = { keys: PodPayload["keys"]; failure: PodSendResult | null };

// Sube lo que falta, en orden. Un fallo devuelve las claves ya obtenidas.
async function uploadMissingFiles(
  pod: PodPayload,
  options: SendOptions,
): Promise<Uploaded> {
  const keys = { ...pod.keys };
  for (const asset of ["photo", "signature"] as const) {
    if (keys[asset] !== null) continue;
    const rejection = { status: null as number | null };
    try {
      const { fileKey } = await uploadWithPresignedUrl({
        file: pod.files[asset],
        requestUrl: urlRequester(
          pod.orderId,
          asset,
          pod.files[asset],
          rejection,
        ),
      });
      keys[asset] = fileKey;
      options.onKey?.(asset, fileKey);
    } catch (error) {
      // Un archivo que falta no se arregla reintentando: sube con su nombre.
      if (!isUploadError(error)) throw error;
      // Solo un 4xx del back al pedir la URL es un rechazo del POD; un PUT que
      // la tienda rechaza dos veces es un fallo del archivo, que se reintenta.
      if (error.kind !== "rejected" || rejection.status === null) {
        return {
          keys,
          failure:
            error.kind === "offline"
              ? { kind: "retry", keys, offline: true }
              : { kind: "retry", keys },
        };
      }
      return {
        keys,
        failure: { kind: "rejected", status: rejection.status },
      };
    }
  }
  return { keys, failure: null };
}

// Sube la foto y la firma y registra el POD (research R6). Devuelve cada
// fallo del back o de la red como resultado; solo lanza si un archivo no está
// en el disco.
export async function sendPod(
  pod: PodPayload,
  options: SendOptions = {},
): Promise<PodSendResult> {
  const { keys, failure } = await uploadMissingFiles(pod, options);
  if (failure !== null) return failure;
  const { photo: photoKey, signature: signatureKey } = keys;
  if (photoKey === null || signatureKey === null) {
    throw new Error(`The POD of order ${pod.orderId} is missing a file key`);
  }
  let response;
  try {
    response = await sendWithOccurredAt(pod.occurredAt, (time) =>
      api.POST("/orders/{id}/pod", {
        params: { path: { id: pod.orderId } },
        body: {
          photoKey,
          signatureKey,
          signedByName: pod.receiver.name,
          ...(pod.receiver.role === null
            ? {}
            : { signedByRole: pod.receiver.role }),
          ...(pod.notes === null ? {} : { notes: pod.notes }),
          ...(pod.location === null ? {} : { location: pod.location }),
          ...time,
        },
      }),
    );
  } catch {
    // Un fetch que lanza no llegó al servidor: se lee como falta de red.
    return { kind: "retry", keys, offline: true };
  }
  if (response.data) return { kind: "done", order: response.data };
  const { status } = response.response;
  const verdict = classifyResult({ kind: "response", status });
  return verdict === "rejected"
    ? { kind: "rejected", status }
    : { kind: "retry", keys };
}
