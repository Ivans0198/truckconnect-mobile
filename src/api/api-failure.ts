export type ApiFailureKind =
  | "offline"
  | "server"
  | "forbidden"
  | "not-found"
  | "rate-limited"
  | "rejected";

const NON_RETRYABLE: readonly ApiFailureKind[] = [
  "forbidden",
  "not-found",
  "rejected",
];

// Por qué falló un pedido al back. El `kind` sale del status o del error de
// red, nunca del texto (specs/148-endurecimiento/data-model.md).
export class ApiFailure extends Error {
  readonly kind: ApiFailureKind;
  readonly status: number | undefined;

  constructor(kind: ApiFailureKind, status: number | undefined) {
    super(status === undefined ? `Request failed: ${kind}` : `HTTP ${status}`);
    this.name = "ApiFailure";
    this.kind = kind;
    this.status = status;
  }

  // Reintentar no arregla un 400, un 403 ni un 404.
  get isRetryable(): boolean {
    return !NON_RETRYABLE.includes(this.kind);
  }
}

function kindFromStatus(status: number): ApiFailureKind {
  switch (status) {
    case 400:
      return "rejected";
    case 403:
      return "forbidden";
    case 404:
      return "not-found";
    case 429:
      return "rate-limited";
    default:
      return "server";
  }
}

export function failureFromResponse(response: Response): ApiFailure {
  return new ApiFailure(kindFromStatus(response.status), response.status);
}

// Un fetch que rechaza (sin red, DNS, timeout) no tiene status.
export function failureFromThrown(error: unknown): ApiFailure {
  if (error instanceof ApiFailure) return error;
  return new ApiFailure("offline", undefined);
}

type Settled<T> = { data?: T; response: Response };

// Espera el pedido de openapi-fetch y devuelve `data`; ante un no-2xx o un
// fetch que rechaza lanza un ApiFailure.
export async function unwrapResponse<T>(
  request: Promise<Settled<T>>,
): Promise<T> {
  let result: Settled<T>;
  try {
    result = await request;
  } catch (error) {
    throw failureFromThrown(error);
  }
  if (!result.response.ok) throw failureFromResponse(result.response);
  return result.data as T;
}
