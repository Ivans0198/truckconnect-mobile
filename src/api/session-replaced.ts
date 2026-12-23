// El back contesta 401 con `error: "SESSION_REPLACED"` cuando el conductor
// entró en otro teléfono (API #188).
const HTTP_UNAUTHORIZED = 401;
const SESSION_REPLACED = "SESSION_REPLACED";

// Para un body que openapi-fetch ya leyó (`error` del resultado).
export function isSessionReplacedBody(body: unknown): boolean {
  return (
    typeof body === "object" &&
    body !== null &&
    "error" in body &&
    body.error === SESSION_REPLACED
  );
}

// Lee una copia: el body de la respuesta original sigue disponible para quien
// la espera.
export async function isSessionReplaced(response: Response): Promise<boolean> {
  if (response.status !== HTTP_UNAUTHORIZED) return false;
  try {
    return isSessionReplacedBody(await response.clone().json());
  } catch {
    return false;
  }
}
