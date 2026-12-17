import { QueryClient } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { orderKey } from "@/orders/queries";
import { directories, files } from "@/test/file-system-double";
import {
  atDeliveryOrder,
  cancelledOrder,
  deliveredOrder,
  inTransitOrder,
} from "@/test/order-fixtures";
import { DRIVER_ID, queuedPod } from "@/test/queue-fixtures";
import { apiUrl, server } from "@/test/server";

import { createPodSender } from "./pod-sender";
import { useQueueStore } from "./queue-store";

jest.mock("@/uploads/read-file", () => ({
  readFile: jest.fn(async (uri: string) => {
    const { files: disk } = jest.requireActual("@/test/file-system-double");
    const content = disk.get(uri);
    if (content === undefined)
      throw new Error(`The file ${uri} does not exist`);
    return { body: new Blob([content]), sizeBytes: content.length };
  }),
}));

const ORDER_ID = atDeliveryOrder.id;
const FOLDER = `file:///documents/pod/${DRIVER_ID}/${ORDER_ID}/`;
const delivered = { ...atDeliveryOrder, status: "DELIVERED" as const };
const SAVED_FOR_A_WEEK =
  "Your proof of delivery was not sent. The photo and signature are kept on this phone for 7 days.";

let uploadUrls: string[];

function setup(overrides: Parameters<typeof queuedPod>[0] = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const action = queuedPod({ orderId: ORDER_ID, ...overrides });
  useQueueStore.setState({ actions: [action], notices: [] });
  return { client, action, send: createPodSender(client) };
}

function serveRegister(response: () => Response): void {
  server.use(http.post(apiUrl("/orders/:id/pod"), response));
}

function serveOrder(order: unknown, status = 200): void {
  server.use(
    http.get(apiUrl("/orders/:id"), () =>
      HttpResponse.json(order as object, { status }),
    ),
  );
}

beforeEach(() => {
  uploadUrls = [];
  directories.add(FOLDER);
  files.set(`${FOLDER}photo.jpg`, "photo-bytes");
  files.set(`${FOLDER}signature.png`, "sig-bytes");
  server.use(
    http.post(apiUrl("/orders/:id/pod/upload-url"), async ({ request }) => {
      const { asset } = (await request.json()) as { asset: string };
      uploadUrls.push(asset);
      return HttpResponse.json(
        {
          uploadUrl: "https://r2.test/pod-upload",
          fileKey: `pod/${asset}-key`,
          expiresInSeconds: 900,
        },
        { status: 201 },
      );
    }),
  );
});

describe("the POD sender", () => {
  it("uploads, registers, is done, stores the order and deletes the files", async () => {
    serveRegister(() => HttpResponse.json(delivered));
    const { client, send, action } = setup();

    const result = await send(action);

    expect(result).toEqual({ kind: "done" });
    expect(uploadUrls).toEqual(["photo", "signature"]);
    expect(client.getQueryData(orderKey(ORDER_ID))).toEqual(delivered);
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(false);
    expect(directories.has(FOLDER)).toBe(false);
  });

  it("saves each key in the queue as the file goes up and retries after a server error", async () => {
    serveRegister(() =>
      HttpResponse.json({ message: "later" }, { status: 503 }),
    );
    const { send, action } = setup();

    const result = await send(action);

    expect(result).toEqual({ kind: "retry" });
    expect(useQueueStore.getState().actions[0]).toMatchObject({
      keys: { photo: "pod/photo-key", signature: "pod/signature-key" },
    });
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(true);
  });

  it("does not upload again a file whose key is already saved", async () => {
    serveRegister(() => HttpResponse.json(delivered));
    const { send, action } = setup({
      keys: { photo: "pod/saved-photo-key", signature: null },
    });
    let registeredWith: unknown;
    server.use(
      http.post(apiUrl("/orders/:id/pod"), async ({ request }) => {
        registeredWith = await request.json();
        return HttpResponse.json(delivered);
      }),
    );

    await send(action);

    expect(uploadUrls).toEqual(["signature"]);
    expect(registeredWith).toMatchObject({
      photoKey: "pod/saved-photo-key",
      signatureKey: "pod/signature-key",
    });
  });

  it.each([401, 429, 500])("retries on a %i", async (status) => {
    serveRegister(() => HttpResponse.json({ message: "x" }, { status }));
    const { send, action } = setup();

    expect(await send(action)).toEqual({ kind: "retry" });
  });

  it("retries without a network", async () => {
    serveRegister(() => HttpResponse.error());
    const { send, action } = setup();

    expect(await send(action)).toEqual({ kind: "retry", offline: true });
  });

  it("retries, and keeps the POD, when a file is missing from the phone", async () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    files.delete(`${FOLDER}photo.jpg`);
    const { send, action } = setup();

    expect(await send(action)).toEqual({ kind: "retry" });
    logged.mockRestore();
  });

  it("counts a rejection as done when the order is already delivered with its pod (R8)", async () => {
    serveRegister(() => HttpResponse.json({ message: "no" }, { status: 400 }));
    const withPod = {
      ...deliveredOrder,
      id: ORDER_ID,
      pod: { id: "pod-1" },
    };
    serveOrder(withPod);
    const { send, action } = setup();

    expect(await send(action)).toEqual({ kind: "done" });
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(false);
  });

  it("is rejected with the 'not accepted' notice when the order is still at delivery", async () => {
    serveRegister(() => HttpResponse.json({ message: "no" }, { status: 400 }));
    serveOrder(atDeliveryOrder);
    const { send, action } = setup();

    const result = await send(action);

    expect(result).toEqual({
      kind: "rejected",
      order: atDeliveryOrder,
      notice: {
        subject: "order",
        orderId: ORDER_ID,
        orderNumber: atDeliveryOrder.orderNumber,
        message: `Order ${atDeliveryOrder.orderNumber}: your proof of delivery was not accepted. Open the order to send it again.`,
      },
    });
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(true);
  });

  it("is rejected naming the cancellation when the order was cancelled", async () => {
    serveRegister(() => HttpResponse.json({ message: "no" }, { status: 400 }));
    serveOrder(cancelledOrder);
    const { send, action } = setup();

    const result = await send(action);

    expect(result).toMatchObject({ kind: "rejected", order: cancelledOrder });
    expect(result.kind === "rejected" && result.notice.message).toBe(
      `Order ${cancelledOrder.orderNumber} was cancelled: ${cancelledOrder.cancellationReason} ${SAVED_FOR_A_WEEK}`,
    );
  });

  it("is rejected naming the real status when the order moved on", async () => {
    serveRegister(() => HttpResponse.json({ message: "no" }, { status: 400 }));
    serveOrder(inTransitOrder);
    const { send, action } = setup();

    const result = await send(action);

    expect(result.kind === "rejected" && result.notice.message).toBe(
      `Order ${inTransitOrder.orderNumber} is now in transit. ${SAVED_FOR_A_WEEK}`,
    );
  });

  it.each([403, 404])(
    "is rejected as no longer assigned when the back answers %i for the order",
    async (status) => {
      serveRegister(() =>
        HttpResponse.json({ message: "no" }, { status: 400 }),
      );
      serveOrder({ message: "gone" }, status);
      const { client, send, action } = setup();
      client.setQueryData(orderKey(ORDER_ID), atDeliveryOrder);

      const result = await send(action);

      expect(result).toEqual({
        kind: "rejected",
        order: null,
        notice: {
          subject: "order",
          orderId: ORDER_ID,
          orderNumber: atDeliveryOrder.orderNumber,
          message: `Order ${atDeliveryOrder.orderNumber} is no longer assigned to you. ${SAVED_FOR_A_WEEK}`,
        },
      });
    },
  );

  it("retries when the order cannot be read after a rejection", async () => {
    serveRegister(() => HttpResponse.json({ message: "no" }, { status: 400 }));
    serveOrder({ message: "boom" }, 500);
    const { send, action } = setup();

    expect(await send(action)).toEqual({ kind: "retry" });
  });
});

describe("the POD sender and the time of the delivery (#215)", () => {
  const SUBMITTED_AT = "2026-11-26T20:40:00.000Z";

  function serveRegisterInTurn(
    ...responses: Response[]
  ): Record<string, unknown>[] {
    const bodies: Record<string, unknown>[] = [];
    server.use(
      http.post(apiUrl("/orders/:id/pod"), async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>);
        const response = responses[bodies.length - 1];
        if (response === undefined) throw new Error("Unexpected request");
        return response;
      }),
    );
    return bodies;
  }

  const ok = () => HttpResponse.json(delivered);
  const badRequest = (message: string | string[]) =>
    HttpResponse.json({ statusCode: 400, message }, { status: 400 });

  it("sends the captured time of a POD submitted offline", async () => {
    const bodies = serveRegisterInTurn(ok());
    const { send, action } = setup({ occurredAt: SUBMITTED_AT });

    await send(action);

    expect(bodies).toEqual([
      expect.objectContaining({ occurredAt: SUBMITTED_AT }),
    ]);
  });

  it.each([429, 503])(
    "sends no time, on any attempt, when the server answered %i",
    async (status) => {
      const bodies = serveRegisterInTurn(
        HttpResponse.json({ message: "later" }, { status }),
        ok(),
      );
      const { send, action } = setup();

      expect(await send(action)).toEqual({ kind: "retry" });
      await send({ ...action, attempts: 1 });

      expect(bodies).toHaveLength(2);
      expect(bodies[0]).not.toHaveProperty("occurredAt");
      expect(bodies[1]).not.toHaveProperty("occurredAt");
    },
  );

  it("sends no time on the first attempt of a POD submitted with a connection", async () => {
    const bodies = serveRegisterInTurn(ok());
    const { send, action } = setup();

    await send(action);

    expect(bodies).toHaveLength(1);
    expect(bodies[0]).not.toHaveProperty("occurredAt");
  });

  it.each([
    [
      "earlier than the last event",
      "occurredAt is earlier than the last event",
    ],
    ["malformed", ["occurredAt must be a valid RFC 3339 date"]],
  ])(
    "retries without occurredAt on a 400 because it is %s, without uploading again",
    async (_case, message) => {
      const bodies = serveRegisterInTurn(badRequest(message), ok());
      const { send, action } = setup({ occurredAt: SUBMITTED_AT });

      const result = await send(action);

      expect(result).toEqual({ kind: "done" });
      expect(bodies).toHaveLength(2);
      expect(bodies[0]).toHaveProperty("occurredAt", SUBMITTED_AT);
      expect(bodies[1]).not.toHaveProperty("occurredAt");
      expect(uploadUrls).toEqual(["photo", "signature"]);
    },
  );

  it("retries without occurredAt only once", async () => {
    const bodies = serveRegisterInTurn(
      badRequest("occurredAt is in the future"),
      badRequest("occurredAt is in the future"),
    );
    serveOrder(atDeliveryOrder);
    const { send, action } = setup({ occurredAt: SUBMITTED_AT });

    await send(action);

    expect(bodies).toHaveLength(2);
  });

  it("does not retry without occurredAt on a 400 for another reason", async () => {
    const bodies = serveRegisterInTurn(badRequest("no"));
    serveOrder(atDeliveryOrder);
    const { send, action } = setup({ occurredAt: SUBMITTED_AT });

    await send(action);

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
    "keeps the POD and its files when the retry without occurredAt gets %s",
    async (_case, failure, expected) => {
      serveRegisterInTurn(badRequest("occurredAt is in the future"), failure());
      const { send, action } = setup({ occurredAt: SUBMITTED_AT });

      expect(await send(action)).toEqual(expected);
      expect(files.has(`${FOLDER}photo.jpg`)).toBe(true);
    },
  );
});
