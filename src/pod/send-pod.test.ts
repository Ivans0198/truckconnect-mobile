import { http, HttpResponse } from "msw";

import { files } from "@/test/file-system-double";
import { atDeliveryOrder } from "@/test/order-fixtures";
import { apiUrl, POD_UPLOAD_URL, server } from "@/test/server";

import { sendPod } from "./send-pod";
import type { PodPayload } from "./types";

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
const PHOTO_URI = "file:///documents/pod/d/o/photo.jpg";
const SIGNATURE_URI = "file:///documents/pod/d/o/signature.png";
const PHOTO_BYTES = "photo-bytes";
const SIGNATURE_BYTES = "sig";

function pod(overrides: Partial<PodPayload> = {}): PodPayload {
  return {
    kind: "pod",
    orderId: ORDER_ID,
    files: {
      photo: {
        uri: PHOTO_URI,
        mimeType: "image/jpeg",
        capturedAt: "2026-11-27T01:30:00.000Z",
      },
      signature: {
        uri: SIGNATURE_URI,
        mimeType: "image/png",
        capturedAt: "2026-11-27T01:32:00.000Z",
      },
    },
    receiver: { name: "Sarah Mitchell", role: "Receiving manager" },
    notes: "Left at bay 4",
    location: { lat: -37.92, lng: 145.2 },
    keys: { photo: null, signature: null },
    ...overrides,
  };
}

type UploadRequest = { asset: string; mimeType: string; fileSizeBytes: number };

let uploadRequests: UploadRequest[];
let putHeaders: Headers[];
let registered: Record<string, unknown>[];

beforeEach(() => {
  uploadRequests = [];
  putHeaders = [];
  registered = [];
  files.set(PHOTO_URI, PHOTO_BYTES);
  files.set(SIGNATURE_URI, SIGNATURE_BYTES);
  server.use(
    http.post(apiUrl("/orders/:id/pod/upload-url"), async ({ request }) => {
      const body = (await request.json()) as UploadRequest;
      uploadRequests.push(body);
      return HttpResponse.json(
        {
          uploadUrl: POD_UPLOAD_URL,
          fileKey: `pod/${body.asset}-key`,
          expiresInSeconds: 900,
        },
        { status: 201 },
      );
    }),
    http.put(POD_UPLOAD_URL, ({ request }) => {
      putHeaders.push(request.headers);
      return new HttpResponse(null, { status: 200 });
    }),
    http.post(apiUrl("/orders/:id/pod"), async ({ request }) => {
      registered.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({ ...atDeliveryOrder, status: "DELIVERED" });
    }),
  );
});

describe("sendPod", () => {
  it("asks for one upload URL per file with the real size and MIME type", async () => {
    await sendPod(pod());

    expect(uploadRequests).toEqual([
      {
        asset: "photo",
        mimeType: "image/jpeg",
        fileSizeBytes: PHOTO_BYTES.length,
      },
      {
        asset: "signature",
        mimeType: "image/png",
        fileSizeBytes: SIGNATURE_BYTES.length,
      },
    ]);
  });

  it("uploads both files without an Authorization header", async () => {
    await sendPod(pod());

    expect(putHeaders).toHaveLength(2);
    for (const headers of putHeaders) {
      expect(headers.get("authorization")).toBeNull();
    }
  });

  it("registers the POD with the keys, the receiver, the notes and the location", async () => {
    const result = await sendPod(pod());

    expect(registered).toEqual([
      {
        photoKey: "pod/photo-key",
        signatureKey: "pod/signature-key",
        signedByName: "Sarah Mitchell",
        signedByRole: "Receiving manager",
        notes: "Left at bay 4",
        location: { lat: -37.92, lng: 145.2 },
      },
    ]);
    expect(result).toEqual({
      kind: "done",
      order: { ...atDeliveryOrder, status: "DELIVERED" },
    });
  });

  it("sends only the optional fields that exist", async () => {
    await sendPod(
      pod({
        receiver: { name: "Sarah Mitchell", role: null },
        notes: null,
        location: null,
      }),
    );

    expect(registered[0]).toEqual({
      photoKey: "pod/photo-key",
      signatureKey: "pod/signature-key",
      signedByName: "Sarah Mitchell",
    });
  });

  it("reports each key as soon as its file is uploaded", async () => {
    const onKey = jest.fn();

    await sendPod(pod(), { onKey });

    expect(onKey.mock.calls).toEqual([
      ["photo", "pod/photo-key"],
      ["signature", "pod/signature-key"],
    ]);
  });

  it("does not upload again a file that already has its key", async () => {
    await sendPod(pod({ keys: { photo: "pod/old-photo", signature: null } }));

    expect(uploadRequests.map((request) => request.asset)).toEqual([
      "signature",
    ]);
    expect(registered[0]).toMatchObject({
      photoKey: "pod/old-photo",
      signatureKey: "pod/signature-key",
    });
  });

  it("asks for another URL when the first one expired and goes on", async () => {
    let putAttempts = 0;
    server.use(
      http.put(POD_UPLOAD_URL, () => {
        putAttempts += 1;
        return new HttpResponse(null, {
          status: putAttempts === 1 ? 403 : 200,
        });
      }),
    );

    const result = await sendPod(pod());

    expect(result.kind).toBe("done");
    expect(uploadRequests.filter((r) => r.asset === "photo")).toHaveLength(2);
  });

  it.each([
    ["a server error", 503],
    ["a rate limit", 429],
    ["an expired session", 401],
  ])("asks to retry after %s when registering", async (_name, status) => {
    server.use(
      http.post(apiUrl("/orders/:id/pod"), () =>
        HttpResponse.json({ message: "later" }, { status }),
      ),
    );

    const result = await sendPod(pod());

    expect(result).toEqual({
      kind: "retry",
      keys: { photo: "pod/photo-key", signature: "pod/signature-key" },
    });
  });

  it("asks to retry with the keys it already got when the network drops", async () => {
    server.use(http.put(POD_UPLOAD_URL, () => HttpResponse.error()));

    const result = await sendPod(pod());

    expect(result).toEqual({
      kind: "retry",
      offline: true,
      keys: { photo: null, signature: null },
    });
  });

  it("asks to retry when the storage rejects the file twice", async () => {
    server.use(
      http.put(POD_UPLOAD_URL, () => new HttpResponse(null, { status: 403 })),
    );

    expect(await sendPod(pod())).toEqual({
      kind: "retry",
      keys: { photo: null, signature: null },
    });
  });

  it("asks to retry when the upload URL request hits a server error", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/pod/upload-url"), () =>
        HttpResponse.json({ message: "down" }, { status: 502 }),
      ),
    );

    expect((await sendPod(pod())).kind).toBe("retry");
  });

  it("asks to retry when there is no network at all", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/pod/upload-url"), () =>
        HttpResponse.error(),
      ),
    );

    expect(await sendPod(pod())).toMatchObject({
      kind: "retry",
      offline: true,
    });
  });

  it.each([400, 403, 404])(
    "is rejected on a %i when registering",
    async (status) => {
      server.use(
        http.post(apiUrl("/orders/:id/pod"), () =>
          HttpResponse.json({ message: "no" }, { status }),
        ),
      );

      expect(await sendPod(pod())).toEqual({ kind: "rejected", status });
    },
  );

  it("is rejected when the upload URL request answers 404", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/pod/upload-url"), () =>
        HttpResponse.json({ message: "no" }, { status: 404 }),
      ),
    );

    expect(await sendPod(pod())).toEqual({ kind: "rejected", status: 404 });
  });

  it("throws naming the file when it is missing from the disk", async () => {
    files.delete(SIGNATURE_URI);

    await expect(sendPod(pod())).rejects.toThrow(SIGNATURE_URI);
  });
});
