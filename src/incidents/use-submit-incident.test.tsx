import { act, renderHook, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { CURRENT_ACCOUNT_KEY } from "@/auth/use-current-account";
import { driverAccountFixture } from "@/test/auth-fixtures";
import { directories, files } from "@/test/file-system-double";
import { incident } from "@/test/incident-fixtures";
import { apiUrl, INCIDENT_UPLOAD_URL, server } from "@/test/server";

import { INCIDENTS_KEY } from "./query-keys";
import type { EvidenceFile, IncidentBody } from "./types";
import { useSubmitIncident } from "./use-submit-incident";

jest.mock("@/uploads/read-file", () => ({
  readFile: jest.fn(async (uri: string) => {
    const { files: disk } = jest.requireActual("@/test/file-system-double");
    const content = disk.get(uri);
    if (content === undefined)
      throw new Error(`The file ${uri} does not exist`);
    return { body: new Blob([content]), sizeBytes: content.length };
  }),
}));

const BODY: Omit<IncidentBody, "evidence"> = {
  title: "Gate locked at Braeside",
  reason: "SITE_ACCESS_DENIED",
  description: "Nobody answering at the gate after 20 minutes.",
};
const PHOTO: EvidenceFile = {
  uri: "file:///cache/photo.jpg",
  name: "photo.jpg",
  mimeType: "image/jpeg",
  sizeBytes: 11,
};

type Recorded = { uploadUrls: unknown[]; registered: unknown[]; puts: number };
let recorded: Recorded;
let client: QueryClient;

beforeEach(() => {
  recorded = { uploadUrls: [], registered: [], puts: 0 };
  files.set(PHOTO.uri, "photo-bytes");
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  client.setQueryData(CURRENT_ACCOUNT_KEY, driverAccountFixture);
  server.use(
    http.post(apiUrl("/incidents/upload-url"), async ({ request }) => {
      recorded.uploadUrls.push(await request.json());
      return HttpResponse.json(
        {
          uploadUrl: INCIDENT_UPLOAD_URL,
          fileKey: `incidents/key-${recorded.uploadUrls.length}`,
          expiresInSeconds: 900,
        },
        { status: 201 },
      );
    }),
    http.put(INCIDENT_UPLOAD_URL, () => {
      recorded.puts += 1;
      return new HttpResponse(null, { status: 200 });
    }),
    http.post(apiUrl("/incidents"), async ({ request }) => {
      const body = await request.json();
      recorded.registered.push(body);
      return HttpResponse.json(incident({ id: "inc-new" }), { status: 201 });
    }),
  );
});

function setup() {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(() => useSubmitIncident(), { wrapper });
}

const reportFolders = () =>
  [...directories].filter((uri) => uri.includes("/incidents/"));

describe("useSubmitIncident: a valid report with a connection", () => {
  it("asks one upload URL and one PUT per file, then registers the report", async () => {
    const { result } = await setup();

    let outcome;
    await act(async () => {
      outcome = await result.current.submit(BODY, [PHOTO]);
    });

    expect(outcome).toEqual({ kind: "sent", incidentId: "inc-new" });
    expect(recorded.uploadUrls).toEqual([
      { mimeType: "image/jpeg", fileSizeBytes: 11 },
    ]);
    expect(recorded.puts).toBe(1);
    expect(recorded.registered).toEqual([
      {
        ...BODY,
        evidence: [
          {
            fileKey: "incidents/key-1",
            fileMimeType: "image/jpeg",
            fileSizeBytes: 11,
          },
        ],
      },
    ]);
  });

  it("never sends driverId or a leftover reasonOther", async () => {
    const { result } = await setup();

    await act(async () => {
      await result.current.submit(BODY, []);
    });

    const [sent] = recorded.registered as Record<string, unknown>[];
    expect(sent).not.toHaveProperty("driverId");
    expect(sent).not.toHaveProperty("reasonOther");
    expect(sent).not.toHaveProperty("evidence");
  });

  it("invalidates the incidents and deletes the report folder", async () => {
    const invalidate = jest.spyOn(client, "invalidateQueries");
    const { result } = await setup();

    await act(async () => {
      await result.current.submit(BODY, [PHOTO]);
    });

    expect(invalidate).toHaveBeenCalledWith({ queryKey: INCIDENTS_KEY });
    expect(reportFolders()).toEqual([]);
  });

  it("shows that it is sending and ignores a second tap", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(apiUrl("/incidents"), async ({ request }) => {
        recorded.registered.push(await request.json());
        await gate;
        return HttpResponse.json(incident({ id: "inc-new" }), { status: 201 });
      }),
    );
    const { result } = await setup();

    let first: Promise<unknown> = Promise.resolve();
    let second: unknown;
    await act(async () => {
      first = result.current.submit(BODY, []);
      second = await result.current.submit(BODY, []);
    });

    expect(second).toEqual({ kind: "ignored" });
    await waitFor(() => expect(result.current.isSending).toBe(true));
    release();
    await act(async () => {
      await first;
    });
    expect(recorded.registered).toHaveLength(1);
    expect(result.current.isSending).toBe(false);
  });

  it("asks for another URL when the first one expired, without an error", async () => {
    let puts = 0;
    server.use(
      http.put(INCIDENT_UPLOAD_URL, () => {
        puts += 1;
        return new HttpResponse(null, { status: puts === 1 ? 403 : 200 });
      }),
    );
    const { result } = await setup();

    let outcome;
    await act(async () => {
      outcome = await result.current.submit(BODY, [PHOTO]);
    });

    expect(outcome).toEqual({ kind: "sent", incidentId: "inc-new" });
    expect(recorded.uploadUrls).toHaveLength(2);
  });
});

describe("useSubmitIncident: rejected by the back", () => {
  it.each([400, 403, 404])(
    "returns the message of a %i and leaves nothing on disk",
    async (status) => {
      server.use(
        http.post(apiUrl("/incidents"), () =>
          HttpResponse.json(
            { statusCode: status, message: ["title is too short", "bad"] },
            { status },
          ),
        ),
      );
      const { result } = await setup();

      let outcome;
      await act(async () => {
        outcome = await result.current.submit(BODY, [PHOTO]);
      });

      expect(outcome).toEqual({
        kind: "rejected",
        message: "title is too short. bad",
      });
      expect(files.get(PHOTO.uri)).toBe("photo-bytes");
      expect(reportFolders()).toEqual([]);
      expect(result.current.isSending).toBe(false);
    },
  );
});

describe("useSubmitIncident: temporary failures keep everything", () => {
  it.each([
    ["a server error", () => HttpResponse.json({}, { status: 503 })],
    ["rate limiting", () => HttpResponse.json({}, { status: 429 })],
    ["no network", () => HttpResponse.error()],
  ])(
    "returns not-saved on %s and keeps the originals",
    async (_name, reply) => {
      server.use(http.post(apiUrl("/incidents"), reply));
      const { result } = await setup();

      let outcome;
      await act(async () => {
        outcome = await result.current.submit(BODY, [PHOTO]);
      });

      expect(outcome).toEqual({
        kind: "not-saved",
        message: expect.stringContaining("Nothing you entered was lost"),
      });
      expect(files.get(PHOTO.uri)).toBe("photo-bytes");
      expect(reportFolders()).toEqual([]);
    },
  );

  it("can send again after a failure", async () => {
    server.use(
      http.post(apiUrl("/incidents"), () => HttpResponse.error(), {
        once: true,
      }),
    );
    const { result } = await setup();

    await act(async () => {
      await result.current.submit(BODY, []);
    });
    let outcome;
    await act(async () => {
      outcome = await result.current.submit(BODY, []);
    });

    expect(outcome).toEqual({ kind: "sent", incidentId: "inc-new" });
  });
});
