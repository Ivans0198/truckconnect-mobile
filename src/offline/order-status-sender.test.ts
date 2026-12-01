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

    expect(await setup().send(action())).toEqual({ kind: "retry" });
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
