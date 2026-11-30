import { api } from "@/api/client";
import { classifyResult } from "@/offline/drain";

import type { LocationPayload } from "./fixes";

export type SendLocationResult = "sent" | "retry" | "rejected";

// Un 4xx definitivo se registra y no se reintenta; la red caída o un 5xx sí.
export async function sendLocation(
  payload: LocationPayload,
): Promise<SendLocationResult> {
  let response: Response;
  try {
    ({ response } = await api.POST("/tracking/location", { body: payload }));
  } catch {
    return "retry";
  }
  const verdict = classifyResult({ kind: "response", status: response.status });
  if (verdict === "done") return "sent";
  if (verdict === "retry") return "retry";
  console.error(`POST /tracking/location was rejected with ${response.status}`);
  return "rejected";
}
