import { QueryClient } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";

import { INCIDENTS_KEY } from "@/incidents/query-keys";
import { directories, files } from "@/test/file-system-double";
import { incident } from "@/test/incident-fixtures";
import { DRIVER_ID, queuedIncident } from "@/test/queue-fixtures";
import { apiUrl, server } from "@/test/server";

import { createIncidentSender } from "./incident-sender";
import { useQueueStore } from "./queue-store";

jest.mock("@/incidents/config", () => ({ INCIDENT_DRAFT_RETENTION_DAYS: 9 }));
jest.mock("@/uploads/read-file", () => ({
  readFile: jest.fn(async (uri: string) => {
    const { files: disk } = jest.requireActual("@/test/file-system-double");
    const content = disk.get(uri);
    if (content === undefined)
      throw new Error(`The file ${uri} does not exist`);
    return { body: new Blob([content]), sizeBytes: content.length };
  }),
}));

const REPORT_ID = "report-1";
const FOLDER = `file:///documents/incidents/${DRIVER_ID}/${REPORT_ID}/`;
const PHOTO_URI = `${FOLDER}1.jpg`;

function setup() {
  const client = new QueryClient();
  const invalidate = jest.spyOn(client, "invalidateQueries");
  const action = queuedIncident({
    id: REPORT_ID,
    files: [
      {
        uri: PHOTO_URI,
        name: "photo.jpg",
        mimeType: "image/jpeg",
        sizeBytes: 5,
        fileKey: null,
      },
    ],
  });
  useQueueStore.setState({ actions: [action], notices: [] });
  return { action, invalidate, send: createIncidentSender(client) };
}

function serveRegister(response: () => Response): void {
  server.use(http.post(apiUrl("/incidents"), response));
}

beforeEach(() => {
  directories.add(FOLDER);
  files.set(PHOTO_URI, "photo");
});

describe("the incident sender", () => {
  it("is done, deletes the report folder and invalidates the incidents", async () => {
    serveRegister(() =>
      HttpResponse.json(incident({ id: "inc-1" }), { status: 201 }),
    );
    const { action, send, invalidate } = setup();

    const result = await send(action);

    expect(result).toEqual({ kind: "done" });
    expect(files.has(PHOTO_URI)).toBe(false);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: INCIDENTS_KEY });
  });

  it("keeps the uploaded keys with patch and retries when there is no signal", async () => {
    serveRegister(() => HttpResponse.error());
    const { action, send } = setup();

    const result = await send(action);

    expect(result).toEqual({ kind: "retry" });
    expect(useQueueStore.getState().actions[0]).toMatchObject({
      files: [{ fileKey: "incidents/uploaded-key" }],
    });
    expect(files.has(PHOTO_URI)).toBe(true);
  });

  it("uploads only the files without a key on a retry", async () => {
    const uploads: string[] = [];
    server.use(
      http.post(apiUrl("/incidents/upload-url"), () => {
        uploads.push("url");
        return HttpResponse.json({}, { status: 500 });
      }),
    );
    serveRegister(() =>
      HttpResponse.json(incident({ id: "inc-1" }), { status: 201 }),
    );
    const { action, send } = setup();
    useQueueStore.getState().patch(action.id, {
      files: [{ ...action.files[0]!, fileKey: "incidents/kept" }],
    });

    const result = await send(action);

    expect(uploads).toEqual([]);
    expect(result).toEqual({ kind: "done" });
  });

  it("is rejected with a notice that names the report, the back's message and the deadline", async () => {
    serveRegister(() =>
      HttpResponse.json(
        { statusCode: 400, message: "The order is not yours.", error: "x" },
        { status: 400 },
      ),
    );
    const { action, send } = setup();

    const result = await send(action);

    expect(result).toEqual({
      kind: "rejected",
      order: null,
      message: "The order is not yours.",
      notice: {
        subject: "incident",
        draftId: REPORT_ID,
        message:
          'Your report "Flat tyre" was not accepted: The order is not yours. Open it to fix and send it again. It will be deleted in 9 days if you don\'t send it.',
      },
    });
    expect(files.has(PHOTO_URI)).toBe(true);
  });

  it("does not repeat the full stop when the message already ends with one", async () => {
    serveRegister(() =>
      HttpResponse.json(
        { statusCode: 400, message: "Bad order", error: "x" },
        { status: 400 },
      ),
    );
    const { action, send } = setup();

    const result = await send(action);

    expect(result.kind === "rejected" && result.notice.message).toContain(
      "not accepted: Bad order. Open it",
    );
  });

  it("retries when the files are missing from the disk", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    files.delete(PHOTO_URI);
    const { action, send } = setup();

    expect(await send(action)).toEqual({ kind: "retry" });
  });
});
