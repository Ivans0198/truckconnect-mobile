import type { paths } from "./schema";

type Method = "get" | "post" | "patch" | "delete";

export type UsedEndpoint = {
  [P in keyof paths]: {
    [M in Method & keyof paths[P]]: { method: M; path: P };
  }[Method & keyof paths[P]];
}[keyof paths];

// Cada endpoint del contrato que la app llama con el cliente generado (un
// `api.GET`, `api.POST`, `api.PATCH` o `api.DELETE`). Una fila por endpoint en
// docs/api-audit.md. Si se agrega o quita una llamada, se cambia aquí y allá.
export const USED_ENDPOINTS: readonly UsedEndpoint[] = [
  { method: "post", path: "/auth/login" },
  { method: "post", path: "/auth/refresh" },
  { method: "post", path: "/auth/logout" },
  { method: "get", path: "/auth/me" },
  { method: "get", path: "/orders" },
  { method: "get", path: "/orders/{id}" },
  { method: "post", path: "/orders/{id}/accept" },
  { method: "post", path: "/orders/{id}/reject" },
  { method: "post", path: "/orders/{id}/status" },
  { method: "post", path: "/orders/{id}/pod/upload-url" },
  { method: "post", path: "/orders/{id}/pod" },
  { method: "get", path: "/orders/{id}/evidence" },
  { method: "post", path: "/orders/{id}/evidence/upload-url" },
  { method: "post", path: "/orders/{id}/evidence" },
  { method: "delete", path: "/orders/{id}/evidence/{evidenceId}" },
  { method: "get", path: "/tracking/order/{id}/eta" },
  { method: "post", path: "/tracking/location" },
  { method: "get", path: "/fatigue/status" },
  { method: "get", path: "/fatigue/events" },
  { method: "get", path: "/fatigue/week-summary" },
  { method: "post", path: "/fatigue/start-day" },
  { method: "post", path: "/fatigue/start-break" },
  { method: "post", path: "/fatigue/end-break" },
  { method: "post", path: "/fatigue/end-day" },
  { method: "get", path: "/compliance/documents" },
  { method: "post", path: "/compliance/documents/upload-url" },
  { method: "post", path: "/compliance/documents" },
  { method: "get", path: "/notifications" },
  { method: "patch", path: "/notifications/{id}/read" },
  { method: "patch", path: "/notifications/read-all" },
  { method: "get", path: "/drivers/{id}/stats" },
  { method: "get", path: "/vehicles" },
  { method: "get", path: "/incidents" },
  { method: "get", path: "/incidents/{id}" },
  { method: "post", path: "/incidents/upload-url" },
  { method: "post", path: "/incidents" },
];
