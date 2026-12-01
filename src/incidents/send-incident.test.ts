import { http, HttpResponse } from "msw";

import { files } from "@/test/file-system-double";
import { incident } from "@/test/incident-fixtures";
import { apiUrl, INCIDENT_UPLOAD_URL, server } from "@/test/server";

import { sendIncident } from "./send-incident";
import type { IncidentBody, QueuedEvidence } from "./types";

jest.mock("@/uploads/read-file", () => ({
  readFile: jest.fn(async (uri: string) => {
    const { files: disk } = jest.requireActual("@/test/file-system-double");
    const content = disk.get(uri);
    if (content === undefined)
      throw new Error(`The file ${uri} does not exist`);
    return { body: new Blob([content]), sizeBytes: content.length };
  }),
}));

const PHOTO_URI = "file:///documents/incidents/d/r/1.jpg";
const PDF_URI = "file:///documents/incidents/d/r/2.pdf";
const PHOTO_BYTES = "photo-bytes";
const PDF_BYTES = "pdf";

const body: Omit<IncidentBody, "evidence"> = {
  title: "Flat tyre",
  reason: "VEHICLE_BREAKDOWN",
  description: "Rear left tyre blew out near Clyde Road.",
  orderId: "order-1",
};

function evidence(
  overrides: Partial<QueuedEvidence> = {},
  index = 0,
): QueuedEvidence {
  return index === 0
    ? {
        uri: PHOTO_URI,
        name: "photo",
        mimeType: "image/jpeg",
        sizeBytes: PHOTO_BYTES.length,
        fileKey: null,
        ...overrides,
      }
    : {
        uri: PDF_URI,
        name: "doc",
        mimeType: "application/pdf",
        sizeBytes: PDF_BYTES.length,
        fileKey: null,
        ...overrides,
      };
}

const both = () => [evidence(), evidence({}, 1)];

type UploadRequest = { mimeType: string; fileSizeBytes: number };

let uploadRequests: UploadRequest[];
let putHeaders: Headers[];
let registered: Record<string, unknown>[];

beforeEach(() => {
  uploadRequests = [];
  putHeaders = [];
  registered = [];
  files.set(PHOTO_URI, PHOTO_BYTES);
  files.set(PDF_URI, PDF_BYTES);
  server.use(
    http.post(apiUrl("/incidents/upload-url"), async ({ request }) => {
      const requested = (await request.json()) as UploadRequest;
      uploadRequests.push(requested);
      return HttpResponse.json(
        {
          uploadUrl: INCIDENT_UPLOAD_URL,
          fileKey: `incidents/key-${uploadRequests.length}`,
          expiresInSeconds: 900,
        },
        { status: 201 },
      );
    }),
    http.put(INCIDENT_UPLOAD_URL, ({ request }) => {
      putHeaders.push(request.headers);
      return new HttpResponse(null, { status: 200 });
    }),
    http.post(apiUrl("/incidents"), async ({ request }) => {
      const sent = (await request.json()) as Record<string, unknown>;
      registered.push(sent);
      return HttpResponse.json(incident({ id: "inc-new" }), { status: 201 });
    }),
  );
});

describe("sendIncident", () => {
  it("asks for one upload URL per file with its type and real size", async () => {
    await sendIncident({ body, files: both() });

    expect(uploadRequests).toEqual([
      { mimeType: "image/jpeg", fileSizeBytes: PHOTO_BYTES.length },
      { mimeType: "application/pdf", fileSizeBytes: PDF_BYTES.length },
    ]);
  });

  it("uploads every file without an Authorization header", async () => {
    await sendIncident({ body, files: both() });

    expect(putHeaders).toHaveLength(2);
    for (const headers of putHeaders) {
      expect(headers.get("authorization")).toBeNull();
    }
  });

  it("reports each key as soon as its file is uploaded", async () => {
    const onKey = jest.fn();

    await sendIncident({ body, files: both() }, { onKey });

    expect(onKey.mock.calls).toEqual([
      [0, "incidents/key-1"],
      [1, "incidents/key-2"],
    ]);
  });

  it("registers the report with the evidence and no driverId", async () => {
    const result = await sendIncident({ body, files: both() });

    expect(registered).toEqual([
      {
        ...body,
        evidence: [
          {
            fileKey: "incidents/key-1",
            fileMimeType: "image/jpeg",
            fileSizeBytes: PHOTO_BYTES.length,
          },
          {
            fileKey: "incidents/key-2",
            fileMimeType: "application/pdf",
            fileSizeBytes: PDF_BYTES.length,
          },
        ],
      },
    ]);
    expect(registered[0]).not.toHaveProperty("driverId");
    expect(result).toEqual({
      kind: "done",
      incident: incident({ id: "inc-new" }),
    });
  });

  it("sends a report with no files and no evidence list", async () => {
    const result = await sendIncident({ body, files: [] });

    expect(result.kind).toBe("done");
    expect(uploadRequests).toEqual([]);
    expect(registered[0]).toEqual(body);
  });

  it("does not upload again a file that already has its key", async () => {
    const onKey = jest.fn();

    await sendIncident(
      {
        body,
        files: [evidence({ fileKey: "incidents/old" }), evidence({}, 1)],
      },
      { onKey },
    );

    expect(uploadRequests).toHaveLength(1);
    expect(onKey.mock.calls).toEqual([[1, "incidents/key-1"]]);
    expect(
      (registered[0]?.evidence as { fileKey: string }[]).map((e) => e.fileKey),
    ).toEqual(["incidents/old", "incidents/key-1"]);
  });

  it("asks for another URL when the first one had expired", async () => {
    let urls = 0;
    server.use(
      http.post(apiUrl("/incidents/upload-url"), () => {
        urls += 1;
        return HttpResponse.json(
          {
            uploadUrl: INCIDENT_UPLOAD_URL,
            fileKey: `incidents/renewed-${urls}`,
            expiresInSeconds: urls === 1 ? 0 : 900,
          },
          { status: 201 },
        );
      }),
    );

    const result = await sendIncident({ body, files: [evidence()] });

    expect(result.kind).toBe("done");
    expect(urls).toBe(2);
    expect(registered[0]?.evidence).toMatchObject([
      { fileKey: "incidents/renewed-2" },
    ]);
  });

  it.each([
    ["a server error", 503],
    ["a rate limit", 429],
    ["an expired session", 401],
  ])("asks to retry after %s when registering", async (_name, status) => {
    server.use(
      http.post(apiUrl("/incidents"), () =>
        HttpResponse.json({ message: "later" }, { status }),
      ),
    );

    const result = await sendIncident({ body, files: both() });

    expect(result).toEqual({
      kind: "retry",
      files: [
        evidence({ fileKey: "incidents/key-1" }),
        evidence({ fileKey: "incidents/key-2" }, 1),
      ],
    });
  });

  it("asks to retry with no network when registering", async () => {
    server.use(http.post(apiUrl("/incidents"), () => HttpResponse.error()));

    const result = await sendIncident({ body, files: [evidence()] });

    expect(result).toEqual({
      kind: "retry",
      files: [evidence({ fileKey: "incidents/key-1" })],
    });
  });

  it("keeps the keys already obtained when the second URL fails", async () => {
    server.use(
      http.post(apiUrl("/incidents/upload-url"), async ({ request }) => {
        const requested = (await request.json()) as UploadRequest;
        return requested.mimeType === "image/jpeg"
          ? HttpResponse.json(
              {
                uploadUrl: INCIDENT_UPLOAD_URL,
                fileKey: "incidents/first",
                expiresInSeconds: 900,
              },
              { status: 201 },
            )
          : HttpResponse.json({ message: "later" }, { status: 429 });
      }),
    );

    const result = await sendIncident({ body, files: both() });

    expect(result).toEqual({
      kind: "retry",
      files: [evidence({ fileKey: "incidents/first" }), evidence({}, 1)],
    });
    expect(registered).toEqual([]);
  });

  it("asks to retry with no network when asking for a URL", async () => {
    server.use(
      http.post(apiUrl("/incidents/upload-url"), () => HttpResponse.error()),
    );

    const result = await sendIncident({ body, files: [evidence()] });

    expect(result).toEqual({ kind: "retry", files: [evidence()] });
  });

  it.each([400, 403, 404])(
    "rejects with the back's message on a %s when registering",
    async (status) => {
      server.use(
        http.post(apiUrl("/incidents"), () =>
          HttpResponse.json(
            { statusCode: status, message: ["title too short", "bad reason"] },
            { status },
          ),
        ),
      );

      const result = await sendIncident({ body, files: [] });

      expect(result).toEqual({
        kind: "rejected",
        status,
        message: "title too short. bad reason",
      });
    },
  );

  it.each([400, 403, 404])(
    "rejects on a %s when asking for a URL",
    async (status) => {
      server.use(
        http.post(apiUrl("/incidents/upload-url"), () =>
          HttpResponse.json(
            { statusCode: status, message: "File too large" },
            { status },
          ),
        ),
      );

      const result = await sendIncident({ body, files: [evidence()] });

      expect(result).toEqual({
        kind: "rejected",
        status,
        message: "File too large",
      });
      expect(registered).toEqual([]);
    },
  );

  it("throws with the path when a file is missing from the disk", async () => {
    files.delete(PHOTO_URI);

    await expect(sendIncident({ body, files: [evidence()] })).rejects.toThrow(
      PHOTO_URI,
    );
  });
});
