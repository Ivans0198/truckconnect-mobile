import { QueryClient } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { api } from "@/api/client";
import { evidenceKey } from "@/evidence/queries";
import { evidence } from "@/test/evidence-fixtures";
import { files } from "@/test/file-system-double";
import { inTransitOrder, loadingOrder } from "@/test/order-fixtures";
import { DRIVER_ID, queuedEvidence } from "@/test/queue-fixtures";
import { apiUrl, EVIDENCE_UPLOAD_URL, server } from "@/test/server";

import { createEvidenceSender } from "./evidence-sender";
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

const ORDER_ID = loadingOrder.id;
const URI = `file:///documents/evidence/${DRIVER_ID}/e1.jpg`;

let registered: unknown[];

function setup(overrides: Parameters<typeof queuedEvidence>[0] = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const action = queuedEvidence({
    orderId: ORDER_ID,
    file: {
      uri: URI,
      mimeType: "image/jpeg",
      sizeBytes: 11,
    },
    ...overrides,
  });
  useQueueStore.setState({ actions: [action], notices: [] });
  return { client, action, send: createEvidenceSender(client) };
}

function serveRegister(status: number, body: object = {}): void {
  server.use(
    http.post(apiUrl("/orders/:id/evidence"), () =>
      HttpResponse.json(body, { status }),
    ),
  );
}

function serveOrder(order: object): void {
  server.use(http.get(apiUrl("/orders/:id"), () => HttpResponse.json(order)));
}

beforeEach(() => {
  registered = [];
  files.set(URI, "photo-bytes");
  server.use(
    http.post(apiUrl("/orders/:id/evidence"), async ({ request }) => {
      registered.push(await request.json());
      return HttpResponse.json(evidence({ id: "ev-9" }), { status: 201 });
    }),
  );
});

describe("the evidence sender", () => {
  it("uploads, registers, keeps the file in the list and deletes the local copy", async () => {
    const { client, action, send } = setup();
    client.setQueryData(evidenceKey(ORDER_ID), []);

    const result = await send(action);

    expect(result).toEqual({ kind: "done" });
    expect(registered).toEqual([
      {
        stage: "PICKUP",
        fileKey: "order-evidence/uploaded-key",
        fileMimeType: "image/jpeg",
        fileSizeBytes: 11,
      },
    ]);
    expect(client.getQueryData(evidenceKey(ORDER_ID))).toEqual([
      evidence({ id: "ev-9" }),
    ]);
    expect(files.has(URI)).toBe(false);
  });

  it("retries as offline when the upload has no network", async () => {
    server.use(http.put(EVIDENCE_UPLOAD_URL, () => HttpResponse.error()));
    const { action, send } = setup();

    expect(await send(action)).toEqual({ kind: "retry", offline: true });
    expect(files.has(URI)).toBe(true);
  });

  it("keeps the key so a retry does not upload the file again", async () => {
    serveRegister(500);
    const { action, send } = setup();

    const result = await send(action);

    expect(result).toEqual({ kind: "retry" });
    expect(useQueueStore.getState().actions[0]).toMatchObject({
      fileKey: "order-evidence/uploaded-key",
    });
  });

  it("does not register twice a file the back already has", async () => {
    const fileKey = "order-evidence/kept-key";
    server.use(
      http.get(apiUrl("/orders/:id/evidence"), () =>
        HttpResponse.json([evidence({ fileKey })]),
      ),
    );
    const { action, send } = setup({ fileKey });

    expect(await send(action)).toEqual({ kind: "done" });
    expect(registered).toEqual([]);
  });

  it("rejects only itself, with a notice, when the back does not accept it", async () => {
    serveRegister(400, { message: "The file is too large" });
    serveOrder(loadingOrder);
    const { action, send } = setup();

    const result = await send(action);

    expect(result).toMatchObject({
      kind: "rejected",
      onlyThis: true,
      notice: {
        subject: "order",
        orderId: ORDER_ID,
        message: `Order ${loadingOrder.orderNumber}: a pickup photo or document was not accepted and was not sent. The file is too large`,
      },
    });
  });

  it("retries a conflict while the order is still at the pickup", async () => {
    serveRegister(409);
    serveOrder(loadingOrder);
    const { action, send } = setup();

    expect(await send(action)).toEqual({ kind: "retry" });
  });

  it("rejects a conflict once the order has left the pickup", async () => {
    serveRegister(409);
    serveOrder(inTransitOrder);
    const { action, send } = setup();

    expect(await send(action)).toMatchObject({
      kind: "rejected",
      onlyThis: true,
    });
  });

  it("rejects a file that is no longer on the phone", async () => {
    files.delete(URI);
    serveOrder(loadingOrder);
    const { action, send } = setup();

    expect(await send(action)).toMatchObject({
      kind: "rejected",
      onlyThis: true,
    });
  });

  it("sends nothing when the driver removed the file meanwhile", async () => {
    const { action, send } = setup();
    useQueueStore.setState({ actions: [] });

    expect(await send(action)).toEqual({ kind: "done" });
    expect(registered).toEqual([]);
  });

  it("keeps the notice apart, for this driver, so it is not replaced", async () => {
    serveRegister(400);
    serveOrder(loadingOrder);
    const { send, action } = setup();

    expect(await send(action)).toMatchObject({
      notice: { filesDriverId: DRIVER_ID },
    });
  });
});

describe("a file removed after its upload started", () => {
  const fileKey = "order-evidence/uploaded-key";
  let deletes: number;

  function serveStored(deleteStatus: number): void {
    server.use(
      http.get(apiUrl("/orders/:id/evidence"), () =>
        HttpResponse.json([evidence({ id: "ev-9", fileKey })]),
      ),
      http.delete(apiUrl("/orders/:id/evidence/:evidenceId"), () => {
        deletes += 1;
        return new HttpResponse(null, { status: deleteStatus });
      }),
    );
  }

  beforeEach(() => {
    deletes = 0;
  });

  it("deletes it from the back when removed while registering", async () => {
    serveStored(204);
    server.use(
      http.post(apiUrl("/orders/:id/evidence"), () => {
        const [queued] = useQueueStore.getState().actions;
        useQueueStore.getState().patch(queued!.id, { isRemoved: true });
        return HttpResponse.json(evidence({ id: "ev-9", fileKey }), {
          status: 201,
        });
      }),
    );
    const { client, send, action } = setup();
    client.setQueryData(evidenceKey(ORDER_ID), []);

    expect(await send(action)).toEqual({ kind: "done" });
    expect(deletes).toBe(1);
    expect(client.getQueryData(evidenceKey(ORDER_ID))).toEqual([]);
    expect(files.has(URI)).toBe(false);
  });

  it.each([429, 500])(
    "keeps trying when the delete answers %i",
    async (status) => {
      serveStored(status);
      const { send, action } = setup({ fileKey, isRemoved: true });

      expect(await send(action)).toEqual({ kind: "retry" });
      expect(registered).toEqual([]);
    },
  );

  it("keeps trying when the delete has no network", async () => {
    serveStored(204);
    server.use(
      http.delete(apiUrl("/orders/:id/evidence/:evidenceId"), () =>
        HttpResponse.error(),
      ),
    );
    const { send, action } = setup({ fileKey, isRemoved: true });

    expect(await send(action)).toEqual({ kind: "retry", offline: true });
  });

  it("is done when the back never got it", async () => {
    const { send, action } = setup({ fileKey, isRemoved: true });
    server.use(
      http.get(apiUrl("/orders/:id/evidence"), () => HttpResponse.json([])),
    );

    expect(await send(action)).toEqual({ kind: "done" });
  });

  it("tells the driver when the back no longer lets it be deleted", async () => {
    serveStored(409);
    serveOrder(inTransitOrder);
    const { send, action } = setup({ fileKey, isRemoved: true });

    expect(await send(action)).toMatchObject({
      kind: "rejected",
      notice: {
        message: `Order ${inTransitOrder.orderNumber}: a photo or document you removed could not be deleted. It is still with the order.`,
      },
    });
  });

  it("says nothing when the register of a removed file is rejected", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/evidence"), () => {
        const [queued] = useQueueStore.getState().actions;
        useQueueStore.getState().patch(queued!.id, { isRemoved: true });
        return HttpResponse.json({}, { status: 400 });
      }),
    );
    const { send, action } = setup();

    expect(await send(action)).toEqual({ kind: "done" });
  });

  it("tells the driver when the list can no longer be read", async () => {
    serveOrder(loadingOrder);
    server.use(
      http.get(apiUrl("/orders/:id/evidence"), () =>
        HttpResponse.json({}, { status: 403 }),
      ),
    );
    const { send, action } = setup({ fileKey });

    expect(await send(action)).toMatchObject({ kind: "rejected" });
  });
});

describe("an unexpected failure", () => {
  it("is logged and retried, not taken for a lost signal", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.post(
        apiUrl("/orders/:id/evidence"),
        () =>
          new HttpResponse("not json", {
            status: 201,
            headers: { "Content-Type": "application/json" },
          }),
      ),
    );
    const { send, action } = setup();

    expect(await send(action)).toEqual({ kind: "retry" });
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});

// En el teléfono el fetch global es expo/fetch, que sin red lanza FetchError
// (name "Error"), no el TypeError del fetch de Node que corre en jest.
describe("no network on the phone", () => {
  const fileKey = "order-evidence/uploaded-key";
  const asOnThePhone = {
    onError: () => new Error("Network request failed"),
  };
  let log: jest.SpyInstance;

  beforeEach(() => {
    log = jest.spyOn(console, "error").mockImplementation(() => {});
    api.use(asOnThePhone);
  });

  afterEach(() => {
    api.eject(asOnThePhone);
    log.mockRestore();
  });

  it.each([
    ["asking for the upload URL", "/orders/:id/evidence/upload-url"],
    ["registering the file", "/orders/:id/evidence"],
  ])("retries as offline, without logging, when %s", async (_name, path) => {
    server.use(http.post(apiUrl(path), () => HttpResponse.error()));
    const { action, send } = setup();

    expect(await send(action)).toEqual({ kind: "retry", offline: true });
    expect(log).not.toHaveBeenCalled();
  });

  it("retries as offline, without logging, when deleting the file", async () => {
    server.use(
      http.get(apiUrl("/orders/:id/evidence"), () =>
        HttpResponse.json([evidence({ id: "ev-9", fileKey })]),
      ),
      http.delete(apiUrl("/orders/:id/evidence/:evidenceId"), () =>
        HttpResponse.error(),
      ),
    );
    const { send, action } = setup({ fileKey, isRemoved: true });

    expect(await send(action)).toEqual({ kind: "retry", offline: true });
    expect(log).not.toHaveBeenCalled();
  });
});

describe("a file removed before it had a key", () => {
  it("says nothing when the upload URL is refused", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/evidence/upload-url"), () => {
        useQueueStore.setState({ actions: [] });
        return HttpResponse.json({}, { status: 400 });
      }),
    );
    const { send, action } = setup();

    expect(await send(action)).toEqual({ kind: "done" });
  });
});
