import { melbourneCalendarDate } from "@/format/time";
import type { Order } from "@/orders/types";
import { TEST_API_URL } from "@/test/env";

import { createDevOrdersRoutes } from "./dev-orders-handlers";
import { createMockedFetch } from "./mocked-fetch";

// Viernes 27 de noviembre de 2026, 12:35 en Melbourne.
const NOW = new Date("2026-11-27T01:35:00.000Z");

type Page = { items: Order[]; total: number };

function createFetch(): typeof globalThis.fetch {
  return createMockedFetch({
    routes: createDevOrdersRoutes(TEST_API_URL, () => NOW),
    realFetch: jest.fn(),
    baseUrl: TEST_API_URL,
  });
}

const post = (body?: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

async function listOrders(
  fetch: typeof globalThis.fetch,
  query = "",
): Promise<Page> {
  const response = await fetch(`${TEST_API_URL}/orders${query}`);
  return response.json();
}

describe("dev orders handlers", () => {
  it("lists three orders of today for the test driver", async () => {
    const { items, total } = await listOrders(createFetch());

    expect(total).toBe(3);
    expect(items).toHaveLength(3);
    for (const order of items) {
      expect(melbourneCalendarDate(new Date(order.pickupWindowStart))).toBe(
        "2026-11-27",
      );
    }
  });

  it("filters by the from and to dates", async () => {
    const fetch = createFetch();
    const from = "2026-11-26T13:00:00.000Z";
    const to = "2026-11-27T12:59:59.999Z";

    const today = await listOrders(
      fetch,
      `?from=${from}&to=${to}&sort=pickupWindowStart`,
    );
    const nextWeek = await listOrders(
      fetch,
      "?from=2026-12-05T00:00:00.000Z&to=2026-12-05T23:59:59.999Z",
    );

    expect(today.total).toBe(3);
    expect(nextWeek.total).toBe(0);
  });

  it("filters in_progress and returns an accepted order there", async () => {
    const fetch = createFetch();
    expect((await listOrders(fetch, "?status=in_progress")).total).toBe(0);

    const [first] = (await listOrders(fetch)).items;
    await fetch(`${TEST_API_URL}/orders/${first!.id}/accept`, post());

    const inProgress = await listOrders(fetch, "?status=in_progress");
    expect(inProgress.items.map((order) => order.id)).toEqual([first!.id]);
  });

  it("reads one order and answers 404 for an unknown one", async () => {
    const fetch = createFetch();
    const [first] = (await listOrders(fetch)).items;

    const found = await fetch(`${TEST_API_URL}/orders/${first!.id}`);
    const missing = await fetch(`${TEST_API_URL}/orders/nope`);

    expect(found.status).toBe(200);
    expect((await found.json()).id).toBe(first!.id);
    expect(missing.status).toBe(404);
  });

  it("accepts an ASSIGNED order and refuses to accept it twice", async () => {
    const fetch = createFetch();
    const [first] = (await listOrders(fetch)).items;
    const url = `${TEST_API_URL}/orders/${first!.id}/accept`;

    const accepted = await fetch(url, post());
    const again = await fetch(url, post());

    expect(accepted.status).toBe(200);
    expect((await accepted.json()).status).toBe("ACCEPTED");
    expect(again.status).toBe(400);
  });

  it("advances the status one step at a time", async () => {
    const fetch = createFetch();
    const [first] = (await listOrders(fetch)).items;
    const id = first!.id;
    await fetch(`${TEST_API_URL}/orders/${id}/accept`, post());

    const step = await fetch(
      `${TEST_API_URL}/orders/${id}/status`,
      post({ status: "EN_ROUTE_PICKUP" }),
    );

    expect(step.status).toBe(200);
    expect((await step.json()).status).toBe("EN_ROUTE_PICKUP");
  });

  it("answers 400 when the status skips a step or repeats", async () => {
    const fetch = createFetch();
    const [first] = (await listOrders(fetch)).items;
    const url = `${TEST_API_URL}/orders/${first!.id}/status`;
    await fetch(`${TEST_API_URL}/orders/${first!.id}/accept`, post());

    const skipped = await fetch(url, post({ status: "LOADING" }));
    const repeated = await fetch(url, post({ status: "ACCEPTED" }));

    expect(skipped.status).toBe(400);
    expect(repeated.status).toBe(400);
  });

  it.each([
    [2, 400],
    [3, 200],
    [500, 200],
    [501, 400],
  ])("rejects with a %i character reason: %i", async (length, status) => {
    const fetch = createFetch();
    const [first] = (await listOrders(fetch)).items;

    const response = await fetch(
      `${TEST_API_URL}/orders/${first!.id}/reject`,
      post({ reason: "a".repeat(length) }),
    );

    expect(response.status).toBe(status);
  });

  it("drops a rejected order from the list", async () => {
    const fetch = createFetch();
    const [first] = (await listOrders(fetch)).items;
    await fetch(
      `${TEST_API_URL}/orders/${first!.id}/reject`,
      post({ reason: "Truck is in the workshop" }),
    );

    const { items } = await listOrders(fetch);

    expect(items.map((order) => order.id)).not.toContain(first!.id);
  });

  it("answers the ETA of an order", async () => {
    const fetch = createFetch();
    const [first] = (await listOrders(fetch)).items;

    const response = await fetch(
      `${TEST_API_URL}/tracking/order/${first!.id}/eta`,
    );

    expect(response.status).toBe(200);
    expect((await response.json()).etaMinutes).toBeGreaterThan(0);
  });

  it("accepts a tracking location", async () => {
    const response = await createFetch()(
      `${TEST_API_URL}/tracking/location`,
      post({ lat: -37.8, lng: 144.9 }),
    );

    expect(response.status).toBe(201);
  });
  describe("proof of delivery", () => {
    const STATUSES = [
      "EN_ROUTE_PICKUP",
      "AT_PICKUP",
      "LOADING",
      "IN_TRANSIT",
      "AT_DELIVERY",
    ];

    async function orderAtDelivery(fetch: typeof globalThis.fetch) {
      const [first] = (await listOrders(fetch)).items;
      const id = first!.id;
      await fetch(`${TEST_API_URL}/orders/${id}/accept`, post());
      for (const status of STATUSES) {
        await fetch(`${TEST_API_URL}/orders/${id}/status`, post({ status }));
      }
      return id;
    }

    const requestUrl = (
      fetch: typeof globalThis.fetch,
      id: string,
      asset: "photo" | "signature",
    ) =>
      fetch(
        `${TEST_API_URL}/orders/${id}/pod/upload-url`,
        post({ asset, mimeType: "image/jpeg", fileSizeBytes: 1000 }),
      );

    it("answers an upload URL served by the same mock, and its PUT with 200", async () => {
      const fetch = createFetch();
      const id = await orderAtDelivery(fetch);

      const response = await requestUrl(fetch, id, "photo");
      const body = await response.json();
      const put = await fetch(body.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "image/jpeg" },
        body: "bytes",
      });

      expect(response.status).toBe(201);
      expect(body.uploadUrl.startsWith(TEST_API_URL)).toBe(true);
      expect(body.fileKey).toEqual(expect.any(String));
      expect(body.expiresInSeconds).toBeGreaterThan(0);
      expect(put.status).toBe(200);
    });

    it("answers 404 for the upload URL of an unknown order", async () => {
      const response = await requestUrl(createFetch(), "nope", "photo");

      expect(response.status).toBe(404);
    });

    it("leaves the order DELIVERED with its pod when the POD is registered", async () => {
      const fetch = createFetch();
      const id = await orderAtDelivery(fetch);
      const photo = await (await requestUrl(fetch, id, "photo")).json();
      const signature = await (await requestUrl(fetch, id, "signature")).json();

      const registered = await fetch(
        `${TEST_API_URL}/orders/${id}/pod`,
        post({
          photoKey: photo.fileKey,
          signatureKey: signature.fileKey,
          signedByName: "Pat Receiving",
          signedByRole: "Dock manager",
          notes: "Left at the dock",
        }),
      );
      const order = (await registered.json()) as Order;
      const reread = (await (
        await fetch(`${TEST_API_URL}/orders/${id}`)
      ).json()) as Order;

      expect(registered.status).toBe(200);
      expect(order.status).toBe("DELIVERED");
      expect(order.pod?.signedByName).toBe("Pat Receiving");
      expect(order.pod?.signedByRole).toBe("Dock manager");
      expect(order.pod?.notes).toBe("Left at the dock");
      expect(reread.status).toBe("DELIVERED");
      expect(reread.pod?.id).toBe(order.pod?.id);
    });

    it.each([
      ["a past time", "2026-11-27T01:20:00.000Z", 200],
      ["a malformed time", "yesterday", 400],
      ["a time more than 2 minutes ahead", "2026-11-27T01:40:00.000Z", 400],
    ])(
      "checks occurredAt like the back: %s",
      async (_name, occurredAt, status) => {
        const fetch = createFetch();
        const id = await orderAtDelivery(fetch);

        const response = await fetch(
          `${TEST_API_URL}/orders/${id}/pod`,
          post({
            photoKey: "photo",
            signatureKey: "signature",
            signedByName: "Pat Receiving",
            occurredAt,
          }),
        );
        const body = await response.json();

        expect(response.status).toBe(status);
        if (status === 200) expect(body.deliveredAt).toBe(occurredAt);
        else expect(body.message).toContain("occurredAt");
      },
    );

    it("answers 400 when the order is not at delivery or the body is incomplete", async () => {
      const fetch = createFetch();
      const [first] = (await listOrders(fetch)).items;
      const url = `${TEST_API_URL}/orders/${first!.id}/pod`;
      const full = {
        photoKey: "a",
        signatureKey: "b",
        signedByName: "Pat",
      };

      const early = await fetch(url, post(full));
      const id = await orderAtDelivery(fetch);
      const incomplete = await fetch(
        `${TEST_API_URL}/orders/${id}/pod`,
        post({ photoKey: "a" }),
      );

      expect(early.status).toBe(400);
      expect(incomplete.status).toBe(400);
    });
  });

  it("keeps the evidence of an order until it is removed", async () => {
    const fetch = createFetch();
    const [first] = (await listOrders(fetch)).items;
    const url = `${TEST_API_URL}/orders/${first!.id}/evidence`;
    const target = await (
      await fetch(`${url}/upload-url`, post({ stage: "PICKUP" }))
    ).json();
    expect((await fetch(target.uploadUrl, { method: "PUT" })).status).toBe(200);

    const added = await (
      await fetch(url, post({ stage: "PICKUP", fileKey: target.fileKey }))
    ).json();
    expect(await (await fetch(url)).json()).toEqual([added]);
    const removed = await fetch(`${url}/${added.id}`, { method: "DELETE" });

    expect(removed.status).toBe(204);
    expect(await (await fetch(url)).json()).toEqual([]);
  });
});
