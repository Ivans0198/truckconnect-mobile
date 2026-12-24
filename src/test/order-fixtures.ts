import type { components } from "@/api/schema";
import type { CapturedFile, PodDraft } from "@/pod/types";

type Order = components["schemas"]["OrderResponseDto"];
type OrderStatus = components["schemas"]["OrderStatus"];
type OrderEvent = components["schemas"]["OrderEventResponseDto"];
type Eta = components["schemas"]["EtaResponseDto"];

// Viernes 27 de noviembre de 2026, 12:35 en Melbourne: el mismo "ahora" de
// tests/support/app.ts.
const PICKUP_START = "2026-11-26T22:00:00.000Z"; // 9:00 AM en Melbourne
const PICKUP_END = "2026-11-26T23:00:00.000Z"; // 10:00 AM
const DELIVERY_START = "2026-11-27T01:00:00.000Z"; // 12:00 PM
const DELIVERY_END = "2026-11-27T03:00:00.000Z"; // 2:00 PM

export const orderFixture: Order = {
  source: "MANUAL",
  orderType: "SCHEDULED",
  status: "ASSIGNED",
  truckTypeRequired: "RIGID",
  cancellationCause: null,
  id: "order-1",
  orderNumber: "TC-1001",
  clientId: "client-1",
  externalReference: "PO-7788",
  driverId: "11111111-1111-4111-8111-111111111111",
  vehicleId: "vehicle-1",
  createdById: "admin-1",
  pickupAddress: "12 Dohertys Rd",
  pickupSuburb: "Laverton North",
  pickupPostcode: "3026",
  pickupLat: -37.8,
  pickupLng: 144.78,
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
  pickupWindowStart: PICKUP_START,
  pickupWindowEnd: PICKUP_END,
  deliveryWindowStart: DELIVERY_START,
  deliveryWindowEnd: DELIVERY_END,
  totalPallets: 8,
  totalSpaces: 8,
  maxHeightM: 1.8,
  totalWeightKg: 3200,
  description: "Packaged groceries",
  specialInstructions: "Keep dry.",
  requiresTailLift: true,
  requiresHandUnload: false,
  cargoLines: [
    { id: "line-1", unit: "PALLET", quantity: 8, spaces: 8, description: null },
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
  assignedAt: "2026-11-26T08:00:00.000Z",
  acceptedAt: null,
  pickedUpAt: null,
  deliveredAt: null,
  cancelledAt: null,
  cancellationReason: null,
  createdAt: "2026-11-25T08:00:00.000Z",
  updatedAt: "2026-11-26T08:00:00.000Z",
  events: [],
};

export function orderEvent(
  fromStatus: OrderStatus | null,
  toStatus: OrderStatus,
  createdAt: string,
): OrderEvent {
  return {
    id: `event-${toStatus}`,
    eventType: "STATUS_CHANGED",
    fromStatus,
    toStatus,
    actorId: orderFixture.driverId,
    actorRole: "DRIVER",
    notes: null,
    createdAt,
  };
}

export function orderWithStatus(status: OrderStatus): Order {
  return { ...orderFixture, id: `order-${status}`, status };
}

export const assignedOrder = orderWithStatus("ASSIGNED");

export const acceptedOrder: Order = {
  ...orderWithStatus("ACCEPTED"),
  acceptedAt: "2026-11-26T22:30:00.000Z",
  events: [orderEvent("ASSIGNED", "ACCEPTED", "2026-11-26T22:30:00.000Z")],
};

export const enRoutePickupOrder = orderWithStatus("EN_ROUTE_PICKUP");
export const atPickupOrder = orderWithStatus("AT_PICKUP");
export const loadingOrder = orderWithStatus("LOADING");
export const inTransitOrder = orderWithStatus("IN_TRANSIT");
// Con su evento de llegada: de ahí sale la hora "Arrived" del resumen del POD.
export const AT_DELIVERY_ARRIVED_AT = "2026-11-27T01:10:00.000Z";
export const atDeliveryOrder: Order = {
  ...orderWithStatus("AT_DELIVERY"),
  events: [orderEvent("IN_TRANSIT", "AT_DELIVERY", AT_DELIVERY_ARRIVED_AT)],
};
export const deliveredOrder = orderWithStatus("DELIVERED");
export const cancelledOrder: Order = {
  ...orderWithStatus("CANCELLED"),
  cancelledAt: "2026-11-26T20:00:00.000Z",
  cancellationReason: "Client cancelled the shipment.",
};

// Una orden por estado, de ASSIGNED a CANCELLED.
export const ordersByStatus: Order[] = [
  assignedOrder,
  acceptedOrder,
  enRoutePickupOrder,
  atPickupOrder,
  loadingOrder,
  inTransitOrder,
  atDeliveryOrder,
  deliveredOrder,
  cancelledOrder,
];

// Sin ningún campo opcional: contacto, ventana de entrega, distancia,
// referencia e instrucciones en null.
export const minimalOrder: Order = {
  ...orderFixture,
  id: "order-minimal",
  orderNumber: "TC-1002",
  externalReference: null,
  pickupContactName: null,
  pickupContactPhone: null,
  pickupInstructions: null,
  deliveryContactName: null,
  deliveryContactPhone: null,
  deliveryInstructions: null,
  deliveryWindowStart: null,
  deliveryWindowEnd: null,
  specialInstructions: null,
  estimatedDistanceKm: null,
  events: undefined,
};

// En curso desde ayer: su pickup quedó en el día anterior pero sigue activa.
export const yesterdayInProgressOrder: Order = {
  ...orderWithStatus("IN_TRANSIT"),
  id: "order-yesterday",
  orderNumber: "TC-0999",
  pickupWindowStart: "2026-11-25T22:00:00.000Z",
  pickupWindowEnd: "2026-11-25T23:00:00.000Z",
  acceptedAt: "2026-11-25T21:30:00.000Z",
  pickedUpAt: "2026-11-25T23:10:00.000Z",
  events: [
    orderEvent("ASSIGNED", "ACCEPTED", "2026-11-25T21:30:00.000Z"),
    orderEvent("ACCEPTED", "EN_ROUTE_PICKUP", "2026-11-25T21:45:00.000Z"),
    orderEvent("EN_ROUTE_PICKUP", "AT_PICKUP", "2026-11-25T22:10:00.000Z"),
    orderEvent("AT_PICKUP", "LOADING", "2026-11-25T22:20:00.000Z"),
    orderEvent("LOADING", "IN_TRANSIT", "2026-11-25T23:10:00.000Z"),
  ],
};

export const etaFixture: Eta = {
  source: "directions",
  etaMinutes: 18,
  etaAt: "2026-11-27T01:53:00.000Z",
  distanceRemainingKm: 9.2,
  currentSpeed: 42,
  lastUpdateAt: "2026-11-27T01:34:00.000Z",
};

export function ordersPage(items: Order[], limit = 100) {
  return {
    items,
    total: items.length,
    page: 1,
    limit,
    totalPages: 1,
  };
}

// Borradores del POD sembrados para las pruebas de los pasos. Los archivos
// viven donde el doble de expo-file-system los espera.
const POD_FOLDER =
  "file:///documents/pod/11111111-1111-4111-8111-111111111111/order-AT_DELIVERY/";

export const podPhotoFile: CapturedFile = {
  uri: `${POD_FOLDER}photo.jpg`,
  mimeType: "image/jpeg",
  capturedAt: "2026-11-27T01:30:00.000Z",
};

export const podSignatureFile: CapturedFile = {
  uri: `${POD_FOLDER}signature.png`,
  mimeType: "image/png",
  capturedAt: "2026-11-27T01:32:00.000Z",
};

const emptyDraft: PodDraft = {
  driverId: orderFixture.driverId!,
  orderId: "order-AT_DELIVERY",
  step: "photo",
  photo: null,
  signature: null,
  receiverName: "",
  receiverRole: "",
  notes: "",
  expiresAt: null,
};

// Solo la foto: el conductor tocó "Use photo" y sigue con la firma.
export const photoOnlyDraft: PodDraft = {
  ...emptyDraft,
  step: "signature",
  photo: podPhotoFile,
};

// Foto y firma: lista para el paso de confirmación.
export const photoAndSignatureDraft: PodDraft = {
  ...emptyDraft,
  step: "confirm",
  photo: podPhotoFile,
  signature: podSignatureFile,
  receiverName: "Pat Receiving",
  receiverRole: "Dock manager",
};
