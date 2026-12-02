import { type ApiFailure, failureFromThrown } from "@/api/api-failure";

// Lo que `viewStateOf` lee de un resultado de TanStack Query.
export type QueryLike<T> = {
  data: T | undefined;
  error: unknown;
  status: "pending" | "error" | "success";
  fetchStatus: "fetching" | "paused" | "idle";
};

export type ViewState<T> =
  | { status: "loading" }
  | { status: "error"; failure: ApiFailure }
  | { status: "empty" }
  | { status: "ready"; data: T; staleFailure?: ApiFailure };

const OFFLINE = failureFromThrown(undefined);

// Decide qué muestra una pantalla (specs/148-endurecimiento/data-model.md).
export function viewStateOf<T>(
  query: QueryLike<T>,
  isEmpty: (data: T) => boolean,
): ViewState<T> {
  const { data } = query;
  if (data !== undefined) {
    if (isEmpty(data)) return { status: "empty" };
    return query.status === "error"
      ? { status: "ready", data, staleFailure: failureFromThrown(query.error) }
      : { status: "ready", data };
  }
  if (query.status === "error") {
    return { status: "error", failure: failureFromThrown(query.error) };
  }
  // Sin red, Query deja la primera carga en pausa en vez de fallarla.
  if (query.fetchStatus === "paused") {
    return { status: "error", failure: OFFLINE };
  }
  return { status: "loading" };
}

// Si todas las secciones fallaron, un solo error para la pantalla; si no,
// null y cada sección muestra el suyo.
export function combineSections(
  sections: readonly ViewState<unknown>[],
): { status: "error"; failure: ApiFailure } | null {
  const first = sections[0];
  if (first?.status !== "error") return null;
  return sections.every((section) => section.status === "error") ? first : null;
}
