import type { components } from "@/api/schema";
import { startOfMelbourneDay } from "@/format/time";
import { isInProgress, nextStatusOf } from "@/orders/lifecycle";
import type { Eta, Order } from "@/orders/types";

import { driverAccountFixture } from "./auth-fixtures";
import type { DevRoute } from "./dev-auth-handlers";

type ApiError = components["schemas"]["ApiErrorDto"];
type Evidence = components["schemas"]["OrderEvidenceResponseDto"];

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const PAGE_LIMIT = 100;
const REASON_MIN = 3;
const REASON_MAX = 500;
const ETA_MINUTES = 18;
const ETA_DISTANCE_KM = 9.2;
const ETA_SPEED_KMH = 42;
const UPLOAD_URL_LIFETIME_SECONDS = 900;
const DEV_POD_UPLOADS_PATH = "__dev-pod-uploads";
const DEV_EVIDENCE_PATH = "__dev-evidence";
const HTTP_NO_CONTENT = 204;
const RECEIVER_NAME_MIN = 2;
const MAX_CLOCK_SKEW_MS = 2 * MS_PER_MINUTE;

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

// Como el back: opcional, con formato de fecha y no más de 2 minutos adelante.
function occurredAtError(value: unknown, now: Date): string | null {
  if (value === undefined) return null;
  const time = typeof value === "string" ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(time)) return "occurredAt must be a valid RFC 3339 date";
  if (time > now.getTime() + MAX_CLOCK_SKEW_MS) {
    return "occurredAt is in the future";
  }
  return null;
}

const notFound = (): Response =>
  failure(HTTP_NOT_FOUND, "Order not found", "Not Found");

const escapeForRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function readJsonObject(
  request: Request,
): Promise<Record<string, unknown>> {
  const body: unknown = await request.json().catch(() => null);
  return typeof body === "object" && body !== null
    ? (body as Record<string, unknown>)
    : {};
}

type Seed = {
  number: string;
  hoursFromMidnight: number;
  address: string;
  suburb: string;
  postcode: string;
  lat: number;
  lng: number;
};

const PICKUP_SEEDS: readonly Seed[] = [
  {
    number: "TC-2001",
    hoursFromMidnight: 9,
    address: "12 Dohertys Rd",
    suburb: "Laverton North",
    postcode: "3026",
    lat: -37.8,
    lng: 144.78,
  },
  {
    number: "TC-2002",
    hoursFromMidnight: 11.5,
    address: "45 Sunshine Rd",
    suburb: "Tottenham",
    postcode: "3012",
    lat: -37.79,
    lng: 144.86,
  },
  {
    number: "TC-2003",
    hoursFromMidnight: 14,
    address: "9 Bayview Dr",
    suburb: "Port Melbourne",
    postcode: "3207",
    lat: -37.83,
    lng: 144.93,
  },
];

function seedOrder(
  seed: Seed,
  index: number,
  dayStart: Date,
  now: Date,
): Order {
  const pickupStart = new Date(
    dayStart.getTime() + seed.hoursFromMidnight * MS_PER_HOUR,
  );
  const pickupEnd = new Date(pickupStart.getTime() + MS_PER_HOUR);
  const deliveryStart = new Date(pickupStart.getTime() + 2 * MS_PER_HOUR);
  const deliveryEnd = new Date(deliveryStart.getTime() + 2 * MS_PER_HOUR);
  const stamp = now.toISOString();
  return {
    source: "MANUAL",
    orderType: "SCHEDULED",
    status: "ASSIGNED",
    truckTypeRequired: "RIGID",
    cancellationCause: null,
    id: `dev-order-${index + 1}`,
    orderNumber: seed.number,
    clientId: "dev-client-1",
    externalReference: `PO-${7780 + index}`,
    driverId: driverAccountFixture.id,
    vehicleId: "dev-vehicle-1",
    createdById: "dev-admin-1",
    pickupAddress: seed.address,
    pickupSuburb: seed.suburb,
    pickupPostcode: seed.postcode,
    pickupLat: seed.lat,
    pickupLng: seed.lng,
    pickupContactName: "Sam Warehouse",
    pickupContactPhone: "+61390000001",
    pickupInstructions: "Dock 4, ask for Sam.",
    deliveryAddress: "88 Swanston St",
    deliverySuburb: "Melbourne",
    deliveryPostcode: "3000",
    deliveryLat: -37.81,
    deliveryLng: 144.96,
    deliveryContactName: "Pat Receiving",
    deliveryContactPhone: "+61390000002",
    deliveryInstructions: "Rear loading bay.",
    pickupWindowStart: pickupStart.toISOString(),
    pickupWindowEnd: pickupEnd.toISOString(),
    deliveryWindowStart: deliveryStart.toISOString(),
    deliveryWindowEnd: deliveryEnd.toISOString(),
    totalPallets: 8,
    totalSpaces: 8,
    maxHeightM: 1.8,
    totalWeightKg: 3200,
    description: "Packaged groceries",
    specialInstructions: "Keep dry.",
    requiresTailLift: index === 0,
    requiresHandUnload: false,
    cargoLines: [
      {
        id: `dev-line-${index + 1}`,
        unit: "PALLET",
        quantity: 8,
        spaces: 8,
        description: null,
      },
    ],
    priceSource: "CALCULATED",
    distanceSource: "DIRECTIONS",
    calculatedPriceCents: 48_000,
    rateCardVersionId: null,
    fuelLevyPct: null,
    minimumApplied: null,
    tollsCents: null,
    overrideReason: null,
    overriddenById: null,
    overriddenAt: null,
    priceTotalCents: 48_000,
    pricePerSpaceCents: 6000,
    driverPayoutCents: 33_600,
    ourMarginCents: 14_400,
    estimatedDistanceKm: 18.4,
    actualDistanceKm: null,
    publicTrackingToken: null,
    assignedAt: stamp,
    acceptedAt: null,
    pickedUpAt: null,
    deliveredAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: stamp,
    updatedAt: stamp,
    events: [],
  };
}

const matchesStatus = (order: Order, status: string | null): boolean => {
  if (status === null) return true;
  if (status === "in_progress") return isInProgress(order.status);
  return order.status === status;
};

const matchesRange = (
  order: Order,
  from: string | null,
  to: string | null,
): boolean => {
  const pickup = new Date(order.pickupWindowStart).getTime();
  if (from !== null && pickup < new Date(from).getTime()) return false;
  if (to !== null && pickup > new Date(to).getTime()) return false;
  return true;
};

// Las órdenes viven en memoria mientras la app está abierta: matar la app las
// devuelve al estado de partida. Nunca llega a un build de producción
// (index.js carga estos mocks solo en desarrollo y sin EXPO_PUBLIC_API_URL).
export function createDevOrdersRoutes(
  baseUrl: string,
  now: () => Date,
): DevRoute[] {
  const dayStart = startOfMelbourneDay(now());
  const orders: Order[] = PICKUP_SEEDS.map((seed, index) =>
    seedOrder(seed, index, dayStart, now()),
  );

  const find = (id: string): Order | undefined =>
    orders.find((order) => order.id === id);

  const idOf = (request: Request): string => {
    const segments = new URL(request.url).pathname.split("/");
    const at = segments.indexOf("orders");
    return segments[at + 1] ?? "";
  };

  const trackingIdOf = (request: Request): string => {
    const segments = new URL(request.url).pathname.split("/");
    return segments[segments.indexOf("order") + 1] ?? "";
  };

  function update(order: Order, changes: Partial<Order>): Order {
    Object.assign(order, changes, { updatedAt: now().toISOString() });
    return order;
  }

  function list(request: Request): Response {
    const query = new URL(request.url).searchParams;
    const items = orders.filter(
      (order) =>
        matchesStatus(order, query.get("status")) &&
        matchesRange(order, query.get("from"), query.get("to")),
    );
    return jsonResponse({
      items,
      total: items.length,
      page: 1,
      limit: PAGE_LIMIT,
      totalPages: 1,
    });
  }

  function accept(request: Request): Response {
    const order = find(idOf(request));
    if (order === undefined) return notFound();
    if (order.status !== "ASSIGNED") {
      return badRequest(`Cannot accept an order that is ${order.status}`);
    }
    return jsonResponse(
      update(order, {
        status: "ACCEPTED",
        acceptedAt: now().toISOString(),
      }),
    );
  }

  async function advance(request: Request): Promise<Response> {
    const order = find(idOf(request));
    if (order === undefined) return notFound();
    const body = await readJsonObject(request);
    const next = nextStatusOf(order.status);
    if (next === null || next === "POD" || body.status !== next) {
      return badRequest(
        `Cannot move an order from ${order.status} to ${String(body.status)}`,
      );
    }
    const timeError = occurredAtError(body.occurredAt, now());
    if (timeError !== null) return badRequest(timeError);
    return jsonResponse(update(order, { status: next }));
  }

  async function reject(request: Request): Promise<Response> {
    const order = find(idOf(request));
    if (order === undefined) return notFound();
    const { reason } = await readJsonObject(request);
    if (
      typeof reason !== "string" ||
      reason.length < REASON_MIN ||
      reason.length > REASON_MAX
    ) {
      return badRequest(
        `reason must be between ${REASON_MIN} and ${REASON_MAX} characters`,
      );
    }
    orders.splice(orders.indexOf(order), 1);
    return jsonResponse({ ...order, status: "CREATED", driverId: null });
  }

  function eta(request: Request): Response {
    if (find(trackingIdOf(request)) === undefined) return notFound();
    const arrival = new Date(now().getTime() + ETA_MINUTES * MS_PER_MINUTE);
    const body: Eta = {
      source: "directions",
      etaMinutes: ETA_MINUTES,
      etaAt: arrival.toISOString(),
      distanceRemainingKm: ETA_DISTANCE_KM,
      currentSpeed: ETA_SPEED_KMH,
      lastUpdateAt: now().toISOString(),
    };
    return jsonResponse(body);
  }

  async function track(request: Request): Promise<Response> {
    const body = await readJsonObject(request);
    if (typeof body.lat !== "number" || typeof body.lng !== "number") {
      return badRequest("lat and lng are required");
    }
    return jsonResponse(
      {
        id: "dev-location",
        driverId: driverAccountFixture.id,
        orderId: null,
        latitude: body.lat,
        longitude: body.lng,
        accuracy: null,
        speed: null,
        heading: null,
        batteryLevel: null,
        timestamp: now().toISOString(),
      },
      HTTP_CREATED,
    );
  }

  let uploadsIssued = 0;

  async function issueUploadUrl(request: Request): Promise<Response> {
    const order = find(idOf(request));
    if (order === undefined) return notFound();
    const { asset } = await readJsonObject(request);
    if (asset !== "photo" && asset !== "signature") {
      return badRequest("asset must be photo or signature");
    }
    uploadsIssued += 1;
    const fileKey = `pod/${order.id}/${asset}-${uploadsIssued}`;
    return jsonResponse(
      {
        uploadUrl: `${baseUrl}/${DEV_POD_UPLOADS_PATH}/${fileKey}`,
        fileKey,
        expiresInSeconds: UPLOAD_URL_LIFETIME_SECONDS,
      },
      HTTP_CREATED,
    );
  }

  // Registrar el POD deja la orden en DELIVERED, como hace el back.
  async function registerPod(request: Request): Promise<Response> {
    const order = find(idOf(request));
    if (order === undefined) return notFound();
    if (order.status !== "AT_DELIVERY") {
      return badRequest(`Cannot deliver an order that is ${order.status}`);
    }
    const body = await readJsonObject(request);
    const { photoKey, signatureKey, signedByName, signedByRole, notes } = body;
    if (
      typeof photoKey !== "string" ||
      typeof signatureKey !== "string" ||
      typeof signedByName !== "string" ||
      signedByName.length < RECEIVER_NAME_MIN
    ) {
      return badRequest("photoKey, signatureKey and signedByName are required");
    }
    const timeError = occurredAtError(body.occurredAt, now());
    if (timeError !== null) return badRequest(timeError);
    const stamp = now().toISOString();
    return jsonResponse(
      update(order, {
        status: "DELIVERED",
        deliveredAt:
          typeof body.occurredAt === "string" ? body.occurredAt : stamp,
        pod: {
          id: `dev-pod-${order.id}`,
          driverId: driverAccountFixture.id,
          photoUrl: `${baseUrl}/${DEV_POD_UPLOADS_PATH}/${photoKey}`,
          photoUploadedAt: stamp,
          signatureUrl: `${baseUrl}/${DEV_POD_UPLOADS_PATH}/${signatureKey}`,
          signedAt: stamp,
          signedByName,
          signedByRole: typeof signedByRole === "string" ? signedByRole : null,
          signatureLatitude: null,
          signatureLongitude: null,
          notes: typeof notes === "string" ? notes : null,
          createdAt: stamp,
        },
      }),
    );
  }

  let evidence: Evidence[] = [];

  async function issueEvidenceUrl(request: Request): Promise<Response> {
    const order = find(idOf(request));
    if (order === undefined) return notFound();
    const { stage } = await readJsonObject(request);
    uploadsIssued += 1;
    const fileKey = `order-evidence/${order.id}/${String(stage)}/${uploadsIssued}`;
    return jsonResponse(
      {
        uploadUrl: `${baseUrl}/${DEV_EVIDENCE_PATH}/${fileKey}`,
        fileKey,
        expiresInSeconds: UPLOAD_URL_LIFETIME_SECONDS,
      },
      HTTP_CREATED,
    );
  }

  async function addEvidence(request: Request): Promise<Response> {
    const order = find(idOf(request));
    if (order === undefined) return notFound();
    const body = await readJsonObject(request);
    const row: Evidence = {
      id: `dev-evidence-${uploadsIssued}`,
      orderId: order.id,
      stage: body.stage as Evidence["stage"],
      driverId: driverAccountFixture.id,
      fileKey: String(body.fileKey),
      fileMimeType: String(body.fileMimeType),
      fileSizeBytes: Number(body.fileSizeBytes),
      latitude: null,
      longitude: null,
      downloadUrl: `${baseUrl}/${DEV_EVIDENCE_PATH}/${String(body.fileKey)}`,
      createdAt: now().toISOString(),
    };
    evidence = [...evidence, row];
    return jsonResponse(row, HTTP_CREATED);
  }

  function listEvidence(request: Request): Response {
    return jsonResponse(
      evidence.filter((row) => row.orderId === idOf(request)),
    );
  }

  function removeEvidence(request: Request): Response {
    const id = new URL(request.url).pathname.split("/").pop();
    evidence = evidence.filter((row) => row.id !== id);
    return new Response(null, { status: HTTP_NO_CONTENT });
  }

  const escapedBase = escapeForRegExp(baseUrl);
  const orderPath = (suffix: string): RegExp =>
    new RegExp(`^${escapedBase}/orders/[^/]+${suffix}$`);
  return [
    { method: "GET", url: `${baseUrl}/orders`, handle: list },
    {
      method: "GET",
      url: orderPath(""),
      handle: (request) => {
        const order = find(idOf(request));
        return order === undefined ? notFound() : jsonResponse(order);
      },
    },
    { method: "POST", url: orderPath("/accept"), handle: accept },
    { method: "POST", url: orderPath("/status"), handle: advance },
    { method: "POST", url: orderPath("/reject"), handle: reject },
    {
      method: "POST",
      url: orderPath("/pod/upload-url"),
      handle: issueUploadUrl,
    },
    { method: "POST", url: orderPath("/pod"), handle: registerPod },
    { method: "GET", url: orderPath("/evidence"), handle: listEvidence },
    { method: "POST", url: orderPath("/evidence"), handle: addEvidence },
    {
      method: "POST",
      url: orderPath("/evidence/upload-url"),
      handle: issueEvidenceUrl,
    },
    {
      method: "DELETE",
      url: orderPath("/evidence/[^/]+"),
      handle: removeEvidence,
    },
    {
      method: "PUT",
      url: new RegExp(`^${escapedBase}/${DEV_EVIDENCE_PATH}/.+`),
      handle: () => new Response(null, { status: HTTP_OK }),
    },
    {
      method: "PUT",
      url: new RegExp(`^${escapedBase}/${DEV_POD_UPLOADS_PATH}/.+`),
      handle: () => new Response(null, { status: HTTP_OK }),
    },
    {
      method: "GET",
      url: new RegExp(`^${escapedBase}/tracking/order/[^/]+/eta$`),
      handle: eta,
    },
    { method: "POST", url: `${baseUrl}/tracking/location`, handle: track },
  ];
}
