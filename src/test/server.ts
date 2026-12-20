import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { driverAccountFixture, tokensFixture } from "./auth-fixtures";
import { documentsPage } from "./compliance-fixtures";
import { TEST_API_URL } from "./env";
import { incident, incidentPage } from "./incident-fixtures";
import {
  fatigueEventsFixture,
  fatigueStatusFixture,
  weekSummaryFixture,
} from "./fatigue-fixtures";
import { atDeliveryOrder, ordersPage } from "./order-fixtures";
import { emptyNotificationsPage } from "./notification-fixtures";
import { evidence } from "./evidence-fixtures";
import { driverStatsFixture, vehiclesFixture } from "./profile-fixtures";

export const apiUrl = (path: string): string => `${TEST_API_URL}${path}`;

export const healthOk = http.get(apiUrl("/health"), () =>
  HttpResponse.json({ status: "ok", info: { database: { status: "up" } } }),
);

// Respuestas felices de las cuatro operaciones de auth; cada test las pisa
// con server.use() cuando necesita otro caso.
export const authHandlers = [
  http.post(apiUrl("/auth/login"), () => HttpResponse.json(tokensFixture)),
  http.get(apiUrl("/auth/me"), () => HttpResponse.json(driverAccountFixture)),
  http.post(apiUrl("/auth/refresh"), () => HttpResponse.json(tokensFixture)),
  http.post(
    apiUrl("/auth/logout"),
    () => new HttpResponse(null, { status: 204 }),
  ),
];

// Respuestas felices de las tres lecturas de fatiga.
export const fatigueHandlers = [
  http.get(apiUrl("/fatigue/status"), () =>
    HttpResponse.json(fatigueStatusFixture),
  ),
  http.get(apiUrl("/fatigue/events"), () =>
    HttpResponse.json(fatigueEventsFixture),
  ),
  http.get(apiUrl("/fatigue/week-summary"), () =>
    HttpResponse.json(weekSummaryFixture),
  ),
];

// Respuestas felices de E5: sin documentos ni notificaciones, con las
// estadísticas y los vehículos del perfil. Cada test las pisa con server.use().
export const complianceHandlers = [
  http.get(apiUrl("/compliance/documents"), () =>
    HttpResponse.json(documentsPage([])),
  ),
  http.get(apiUrl("/drivers/:id/stats"), () =>
    HttpResponse.json(driverStatsFixture),
  ),
  http.get(apiUrl("/vehicles"), () =>
    HttpResponse.json({
      items: vehiclesFixture,
      total: vehiclesFixture.length,
      page: 1,
      limit: 100,
      totalPages: 1,
    }),
  ),
  http.get(apiUrl("/notifications"), () =>
    HttpResponse.json(emptyNotificationsPage),
  ),
];

// Respuestas felices de E2: sin órdenes, el detalle en 404 y el ETA en null.
// Las pantallas que ahora piden órdenes siguen pasando; cada test las pisa con
// server.use() cuando necesita datos.
export const orderHandlers = [
  http.get(apiUrl("/orders"), () => HttpResponse.json(ordersPage([]))),
  http.get(apiUrl("/orders/:id"), () =>
    HttpResponse.json({ message: "Order not found" }, { status: 404 }),
  ),
  http.get(apiUrl("/tracking/order/:id/eta"), () => HttpResponse.json(null)),
];

export const POD_UPLOAD_URL = "https://r2.test/pod-upload";

// Respuestas felices del POD: una URL prefirmada, el PUT a ella y el registro,
// que deja la orden en DELIVERED con su `pod`. Cada test las pisa con
// server.use() para los fallos.
export const podHandlers = [
  http.post(apiUrl("/orders/:id/pod/upload-url"), async ({ request }) => {
    const { asset } = (await request.json()) as { asset: string };
    return HttpResponse.json(
      {
        uploadUrl: POD_UPLOAD_URL,
        fileKey: `pod/${asset}-key`,
        expiresInSeconds: 900,
      },
      { status: 201 },
    );
  }),
  http.put(POD_UPLOAD_URL, () => new HttpResponse(null, { status: 200 })),
  http.post(apiUrl("/orders/:id/pod"), async ({ request, params }) => {
    const body = (await request.json()) as {
      signedByName: string;
      signedByRole?: string;
      notes?: string;
    };
    return HttpResponse.json({
      ...atDeliveryOrder,
      id: String(params.id),
      status: "DELIVERED",
      deliveredAt: "2026-11-27T01:40:00.000Z",
      pod: {
        id: "pod-1",
        driverId: atDeliveryOrder.driverId,
        photoUrl: "https://r2.test/pod/photo",
        photoUploadedAt: "2026-11-27T01:40:00.000Z",
        signatureUrl: "https://r2.test/pod/signature",
        signedAt: "2026-11-27T01:40:00.000Z",
        signedByName: body.signedByName,
        signedByRole: body.signedByRole ?? null,
        signatureLatitude: null,
        signatureLongitude: null,
        notes: body.notes ?? null,
        createdAt: "2026-11-27T01:40:00.000Z",
      },
    });
  }),
];

export const EVIDENCE_UPLOAD_URL = "https://r2.test/evidence-upload";

// Respuestas felices de la evidencia: la orden ya tiene una foto de recogida
// (así "Depart to Delivery" queda libre); cada test las pisa con server.use().
export const evidenceHandlers = [
  http.get(apiUrl("/orders/:id/evidence"), ({ params }) =>
    HttpResponse.json([evidence({ orderId: String(params.id) })]),
  ),
  http.post(apiUrl("/orders/:id/evidence/upload-url"), () =>
    HttpResponse.json(
      {
        uploadUrl: EVIDENCE_UPLOAD_URL,
        fileKey: "order-evidence/uploaded-key",
        expiresInSeconds: 900,
      },
      { status: 201 },
    ),
  ),
  http.put(EVIDENCE_UPLOAD_URL, () => new HttpResponse(null, { status: 200 })),
  http.post(apiUrl("/orders/:id/evidence"), async ({ request, params }) => {
    const body = (await request.json()) as { fileKey: string };
    return HttpResponse.json(
      evidence({ id: "ev-new", orderId: String(params.id), ...body }),
      { status: 201 },
    );
  }),
  http.delete(
    apiUrl("/orders/:id/evidence/:evidenceId"),
    () => new HttpResponse(null, { status: 204 }),
  ),
];

export const INCIDENT_UPLOAD_URL = "https://r2.test/incident-upload";

// Respuestas felices de incidentes: lista vacía, un detalle, la URL prefirmada,
// el PUT a ella y el alta (201). Cada test las pisa con server.use().
export const incidentHandlers = [
  http.get(apiUrl("/incidents"), () => HttpResponse.json(incidentPage([]))),
  http.get(apiUrl("/incidents/:id"), ({ params }) =>
    HttpResponse.json(incident({ id: String(params.id) })),
  ),
  http.post(apiUrl("/incidents/upload-url"), () =>
    HttpResponse.json(
      {
        uploadUrl: INCIDENT_UPLOAD_URL,
        fileKey: "incidents/uploaded-key",
        expiresInSeconds: 900,
      },
      { status: 201 },
    ),
  ),
  http.put(INCIDENT_UPLOAD_URL, () => new HttpResponse(null, { status: 200 })),
  http.post(apiUrl("/incidents"), async ({ request }) => {
    const body = (await request.json()) as {
      title: string;
      reason: Parameters<typeof incident>[0]["reason"];
      description: string;
    };
    return HttpResponse.json(incident({ id: "inc-new", ...body }), {
      status: 201,
    });
  }),
];

export const server = setupServer(
  healthOk,
  ...authHandlers,
  ...fatigueHandlers,
  ...complianceHandlers,
  ...orderHandlers,
  ...podHandlers,
  ...evidenceHandlers,
  ...incidentHandlers,
);
