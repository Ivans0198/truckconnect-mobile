import { QueryClient } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { orderKey } from "@/orders/queries";
import {
  atPickupOrder,
  cancelledOrder,
  enRoutePickupOrder,
  loadingOrder,
} from "@/test/order-fixtures";
import { queuedStatus } from "@/test/queue-fixtures";
import { emitLocations, fix as fakeFix } from "@/test/native-doubles";
import { apiUrl, server } from "@/test/server";
import { TRACKING_TASK } from "@/tracking/fixes";
import { defineTrackingTask } from "@/tracking/location-task";
import { startTracking, stopTracking } from "@/tracking/tracking";

import { createOrderStatusSender } from "./order-status-sender";

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
  return { client, send: createOrderStatusSender(client) };
}

function serveStatus(response: () => Response): string[] {
  const sent: string[] = [];
  server.use(
    http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
      sent.push(((await request.json()) as { status: string }).status);
      return response();
    }),
  );
  return sent;
}

const action = (status: "AT_PICKUP" | "LOADING" = "AT_PICKUP") =>
  queuedStatus({ orderId: enRoutePickupOrder.id, status });

describe("order status sender", () => {
  it("posts the status and is done on a 2xx, keeping the order the back returns", async () => {
    const sent = serveStatus(() => HttpResponse.json(atPickupOrder));
    const { client, send } = setup();

    const result = await send(action());

    expect(result).toEqual({ kind: "done" });
    expect(sent).toEqual(["AT_PICKUP"]);
    expect(client.getQueryData(orderKey(enRoutePickupOrder.id))).toEqual(
      atPickupOrder,
    );
  });

  it("asks to retry when the request does not reach the server", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/status"), () => HttpResponse.error()),
    );

    expect(await setup().send(action())).toEqual({
      kind: "retry",
      offline: true,
    });
  });

  it.each([429, 500, 503, 401])("asks to retry on a %i", async (status) => {
    serveStatus(() => HttpResponse.json({ message: "later" }, { status }));

    expect(await setup().send(action())).toEqual({ kind: "retry" });
  });

  it("is done without a notice when a 400 comes and the real status is the same", async () => {
    serveStatus(() =>
      HttpResponse.json({ message: "Invalid transition" }, { status: 400 }),
    );
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(atPickupOrder)),
    );

    expect(await setup().send(action("AT_PICKUP"))).toEqual({ kind: "done" });
  });

  it("is done without a notice when a 400 comes and the real status is later", async () => {
    serveStatus(() =>
      HttpResponse.json({ message: "Invalid transition" }, { status: 400 }),
    );
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(loadingOrder)),
    );

    expect(await setup().send(action("AT_PICKUP"))).toEqual({ kind: "done" });
  });

  it("is rejected with a notice when the order was cancelled", async () => {
    serveStatus(() =>
      HttpResponse.json({ message: "Order is cancelled" }, { status: 400 }),
    );
    server.use(
      http.get(apiUrl("/orders/:id"), () => HttpResponse.json(cancelledOrder)),
    );

    const result = await setup().send(action());

    expect(result).toEqual({
      kind: "rejected",
      notice: {
        subject: "order",
        orderId: enRoutePickupOrder.id,
        orderNumber: cancelledOrder.orderNumber,
        message: `Order ${cancelledOrder.orderNumber} was cancelled: ${cancelledOrder.cancellationReason} Your last changes were not sent.`,
      },
      order: cancelledOrder,
    });
  });

  it("is rejected with a notice when the step does not apply to the real status", async () => {
    serveStatus(() =>
      HttpResponse.json({ message: "Invalid transition" }, { status: 400 }),
    );
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
    );

    const result = await setup().send(action("LOADING"));

    expect(result).toMatchObject({
      kind: "rejected",
      notice: { orderNumber: enRoutePickupOrder.orderNumber },
    });
  });

  it("names the real status in lowercase inside the notice sentence", async () => {
    serveStatus(() =>
      HttpResponse.json({ message: "Invalid transition" }, { status: 400 }),
    );
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
    );

    const result = await setup().send(action("LOADING"));

    expect(result).toMatchObject({
      notice: {
        message: `Order ${enRoutePickupOrder.orderNumber} is now en route to pickup, so your change did not apply. Your last changes were not sent.`,
      },
    });
  });

  it("says the change was not saved when a 400 left the order in the previous status", async () => {
    serveStatus(() =>
      HttpResponse.json({ message: "location must be ..." }, { status: 400 }),
    );
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
    );

    const result = await setup().send(action("AT_PICKUP"));

    expect(result).toMatchObject({
      kind: "rejected",
      notice: {
        message: `Order ${enRoutePickupOrder.orderNumber} could not be updated: the change was not saved. Try again.`,
      },
      order: enRoutePickupOrder,
    });
  });

  it("asks to retry when the real status cannot be read after a rejection", async () => {
    serveStatus(() =>
      HttpResponse.json({ message: "Invalid transition" }, { status: 400 }),
    );
    server.use(http.get(apiUrl("/orders/:id"), () => HttpResponse.error()));

    expect(await setup().send(action())).toEqual({ kind: "retry" });
  });
});

describe("order status sender and the last known position (FR-019)", () => {
  async function bodyFor(): Promise<Record<string, unknown>> {
    let body: Record<string, unknown> = {};
    server.use(
      http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(atPickupOrder);
      }),
    );
    await setup().send(action());
    return body;
  }

  afterEach(() => stopTracking());

  it("sends no location when there is none", async () => {
    expect(await bodyFor()).toEqual({ status: "AT_PICKUP" });
  });

  it("sends the last known position with the change", async () => {
    server.use(
      http.post(
        apiUrl("/tracking/location"),
        () => new HttpResponse(null, { status: 201 }),
      ),
    );
    defineTrackingTask();
    await startTracking({ id: "order-1", orderNumber: "TC-1001" });
    await emitLocations(TRACKING_TASK, [fakeFix(-37.8, 144.9)]);

    expect(await bodyFor()).toEqual({
      status: "AT_PICKUP",
      location: expect.objectContaining({ lat: -37.8, lng: 144.9 }),
    });
  });
});

describe("order status sender and the time of the change (#215)", () => {
  const TAPPED_AT = "2026-11-26T20:05:00.000Z";
  const offlineAction = () => ({ ...action(), occurredAt: TAPPED_AT });

  // Responde cada intento con la siguiente respuesta y guarda los cuerpos.
  function serveInTurn(...responses: Response[]): unknown[] {
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
        bodies.push(await request.json());
        const response = responses[bodies.length - 1];
        if (response === undefined) throw new Error("Unexpected request");
        return response;
      }),
    );
    return bodies;
  }

  const ok = () => HttpResponse.json(atPickupOrder);
  const badRequest = (message: string | string[]) =>
    HttpResponse.json({ statusCode: 400, message }, { status: 400 });

  it("sends the captured time of a change made offline", async () => {
    const bodies = serveInTurn(ok());

    await setup().send(offlineAction());

    expect(bodies).toEqual([{ status: "AT_PICKUP", occurredAt: TAPPED_AT }]);
  });

  it("sends no time when an earlier attempt got an answer from the server", async () => {
    const bodies = serveInTurn(ok());

    await setup().send({ ...action(), attempts: 1 });

    expect(bodies).toEqual([{ status: "AT_PICKUP" }]);
  });

  it("says the retry is for lack of network when the request does not get out", async () => {
    serveInTurn(HttpResponse.error());

    expect(await setup().send(action())).toEqual({
      kind: "retry",
      offline: true,
    });
  });

  it("sends no time on the first attempt of a change made with a connection", async () => {
    const bodies = serveInTurn(ok());

    await setup().send(action());

    expect(bodies).toEqual([{ status: "AT_PICKUP" }]);
  });

  it.each([
    [
      "earlier than the last event",
      "occurredAt 2026-11-26T20:05:00.000Z is earlier than the last event of the order",
    ],
    ["in the future", "occurredAt 2026-11-26T20:05:00.000Z is in the future"],
    ["malformed", ["occurredAt must be a valid RFC 3339 date"]],
  ])(
    "retries without occurredAt on a 400 because it is %s",
    async (_case, message) => {
      const bodies = serveInTurn(badRequest(message), ok());

      const result = await setup().send(offlineAction());

      expect(result).toEqual({ kind: "done" });
      expect(bodies).toEqual([
        { status: "AT_PICKUP", occurredAt: TAPPED_AT },
        { status: "AT_PICKUP" },
      ]);
    },
  );

  it("retries without occurredAt only once", async () => {
    const bodies = serveInTurn(
      badRequest("occurredAt is in the future"),
      badRequest("occurredAt is in the future"),
    );
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
    );

    await setup().send(offlineAction());

    expect(bodies).toHaveLength(2);
  });

  it("does not retry without occurredAt on a 400 for another reason", async () => {
    const bodies = serveInTurn(badRequest("Invalid transition"));
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
    );

    await setup().send(offlineAction());

    expect(bodies).toHaveLength(1);
  });

  it.each([
    [
      "a 503",
      () => HttpResponse.json({ message: "later" }, { status: 503 }),
      { kind: "retry" },
    ],
    [
      "a network failure",
      () => HttpResponse.error(),
      { kind: "retry", offline: true },
    ],
  ])(
    "keeps the change queued when the retry without occurredAt gets %s",
    async (_case, failure, expected) => {
      serveInTurn(badRequest("occurredAt is in the future"), failure());

      expect(await setup().send(offlineAction())).toEqual(expected);
    },
  );
});

describe("order status sender: arrival rejected by the back", () => {
  const rejectWith = (code: string) => {
    serveStatus(() =>
      HttpResponse.json(
        { statusCode: 422, message: "no", code, distanceMeters: 12_500 },
        { status: 422 },
      ),
    );
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(enRoutePickupOrder),
      ),
    );
  };

  it("says how far the driver is on TOO_FAR_FROM_SITE", async () => {
    rejectWith("TOO_FAR_FROM_SITE");

    const result = await setup().send(action());

    expect(result).toMatchObject({
      kind: "rejected",
      notice: {
        message: `Order ${enRoutePickupOrder.orderNumber} was not updated. You're 12.5 km from 12 Dohertys Rd, too far from the site.`,
      },
    });
  });

  it("asks for the location on LOCATION_REQUIRED", async () => {
    rejectWith("LOCATION_REQUIRED");

    const result = await setup().send(action());

    expect(result).toMatchObject({
      kind: "rejected",
      notice: {
        message: `Order ${enRoutePickupOrder.orderNumber} was not updated. Your location is required to confirm the arrival. Turn on location and try again.`,
      },
    });
  });
});
