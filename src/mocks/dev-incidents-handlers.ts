import type { components } from "@/api/schema";
import type { Incident } from "@/incidents/types";

import { driverAccountFixture } from "./auth-fixtures";
import type { DevRoute } from "./dev-auth-handlers";

type ApiError = components["schemas"]["ApiErrorDto"];
type CreateIncident = components["schemas"]["CreateIncidentDto"];
type RequestUploadUrl = components["schemas"]["RequestIncidentUploadUrlDto"];

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const MS_PER_HOUR = 3_600_000;
const UPLOAD_URL_LIFETIME_SECONDS = 900;
const DEV_UPLOADS_PATH = "__dev-uploads";
const REJECTED_TITLE_PREFIX = "Reject test";

const jsonResponse = (body: unknown, status = HTTP_OK): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const failure = (
  statusCode: number,
  message: string,
  error: string,
): Response => {
  const body: ApiError = { statusCode, message, error };
  return jsonResponse(body, statusCode);
};

const badRequest = (message: string): Response =>
  failure(HTTP_BAD_REQUEST, message, "Bad Request");

const escapeForRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const hasText = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" && body !== null
    ? (body as Record<string, unknown>)
    : {};
}

function isCreateIncident(
  body: Record<string, unknown>,
): body is CreateIncident {
  return (
    hasText(body.title) && hasText(body.reason) && hasText(body.description)
  );
}

function isRequestUploadUrl(
  body: Record<string, unknown>,
): body is RequestUploadUrl {
  return hasText(body.mimeType) && typeof body.fileSizeBytes === "number";
}

const EXTENSION_BY_MIME_TYPE: Record<RequestUploadUrl["mimeType"], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

function baseIncident(id: string, at: Date): Incident {
  const instant = at.toISOString();
  return {
    id,
    reason: "VEHICLE_BREAKDOWN",
    status: "OPEN",
    evidence: [],
    reasonOther: null,
    title: null,
    description: null,
    driver: {
      id: driverAccountFixture.id,
      fullName: driverAccountFixture.fullName,
      phone: driverAccountFixture.phone,
    },
    orderId: null,
    orderNumber: null,
    reviewerId: null,
    reviewedAt: null,
    solvedAt: null,
    redactedAt: null,
    legalHold: false,
    createdAt: instant,
    updatedAt: instant,
  };
}

// El reporte que la retención ya redactó: sin texto ni referencias.
function redactedIncident(now: Date): Incident {
  const solved = new Date(now.getTime() - 48 * MS_PER_HOUR).toISOString();
  return {
    ...baseIncident("dev-incident-redacted", new Date(solved)),
    status: "SOLVED",
    driver: null,
    solvedAt: solved,
    redactedAt: solved,
  };
}

function seedIncident(now: Date): Incident {
  return {
    ...baseIncident(
      "dev-incident-1",
      new Date(now.getTime() - 24 * MS_PER_HOUR),
    ),
    title: "Dock gate stuck",
    description: "The gate would not open for ten minutes.",
  };
}

// Los reportes viven en memoria mientras la app está abierta: matar la app los
// devuelve al estado de partida. Nunca llega a un build de producción
// (index.js carga estos mocks solo en desarrollo y sin EXPO_PUBLIC_API_URL).
export function createDevIncidentsRoutes(
  baseUrl: string,
  now: () => Date,
): DevRoute[] {
  // El más nuevo primero, como el back.
  const incidents: Incident[] = [seedIncident(now()), redactedIncident(now())];
  let uploadsIssued = 0;
  let registered = 0;

  function list(request: Request): Response {
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page"));
    const limit = Number(query.get("limit"));
    if (!Number.isInteger(page) || page < 1 || !query.has("page")) {
      return badRequest("page must be a positive integer");
    }
    if (!Number.isInteger(limit) || limit < 1 || !query.has("limit")) {
      return badRequest("limit must be a positive integer");
    }
    const start = (page - 1) * limit;
    return jsonResponse({
      items: incidents.slice(start, start + limit),
      total: incidents.length,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(incidents.length / limit)),
    });
  }

  function detail(request: Request): Response {
    const id = new URL(request.url).pathname.split("/").pop();
    const found = incidents.find((incident) => incident.id === id);
    return found === undefined
      ? failure(HTTP_NOT_FOUND, "Incident not found", "Not Found")
      : jsonResponse(found);
  }

  async function issueUploadUrl(request: Request): Promise<Response> {
    const body = await readJsonObject(request);
    if (!isRequestUploadUrl(body)) {
      return badRequest("mimeType and fileSizeBytes are required");
    }
    uploadsIssued += 1;
    const fileKey = `incidents/dev-upload-${uploadsIssued}.${EXTENSION_BY_MIME_TYPE[body.mimeType]}`;
    return jsonResponse(
      {
        uploadUrl: `${baseUrl}/${DEV_UPLOADS_PATH}/${fileKey}`,
        fileKey,
        expiresInSeconds: UPLOAD_URL_LIFETIME_SECONDS,
      },
      HTTP_CREATED,
    );
  }

  async function register(request: Request): Promise<Response> {
    const body = await readJsonObject(request);
    if (!isCreateIncident(body)) {
      return badRequest("title, reason and description are required");
    }
    // Un título "Reject test..." prueba un rechazo en el emulador.
    if (body.title.startsWith(REJECTED_TITLE_PREFIX)) {
      return badRequest("The back rejected this report on purpose.");
    }
    registered += 1;
    const at = now();
    const created: Incident = {
      ...baseIncident(`dev-incident-new-${registered}`, at),
      reason: body.reason,
      reasonOther: body.reasonOther ?? null,
      title: body.title,
      description: body.description,
      orderId: body.orderId ?? null,
      evidence: (body.evidence ?? []).map((file, index) => ({
        id: `dev-evidence-${registered}-${index + 1}`,
        fileKey: file.fileKey,
        fileMimeType: file.fileMimeType,
        fileSizeBytes: file.fileSizeBytes,
        downloadUrl: `${baseUrl}/${DEV_UPLOADS_PATH}/${file.fileKey}`,
        createdAt: at.toISOString(),
      })),
    };
    incidents.unshift(created);
    return jsonResponse(created, HTTP_CREATED);
  }

  return [
    { method: "GET", url: `${baseUrl}/incidents`, handle: list },
    {
      method: "GET",
      url: new RegExp(`^${escapeForRegExp(baseUrl)}/incidents/[^/]+$`),
      handle: detail,
    },
    {
      method: "POST",
      url: `${baseUrl}/incidents/upload-url`,
      handle: issueUploadUrl,
    },
    {
      method: "PUT",
      url: new RegExp(`^${escapeForRegExp(baseUrl)}/${DEV_UPLOADS_PATH}/.+`),
      handle: () => new Response(null, { status: HTTP_OK }),
    },
    { method: "POST", url: `${baseUrl}/incidents`, handle: register },
  ];
}
