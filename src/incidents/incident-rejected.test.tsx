import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { AppState } from "react-native";

import { endSession } from "@/auth/end-session";
import { CURRENT_ACCOUNT_KEY } from "@/auth/use-current-account";
import { useQueueStore } from "@/offline/queue-store";
import { driverAccountFixture } from "@/test/auth-fixtures";
import { directories, files } from "@/test/file-system-double";
import { incidentPage } from "@/test/incident-fixtures";
import { QueueDrainHost } from "@/test/queue-drain-host";
import { apiUrl, INCIDENT_UPLOAD_URL, server } from "@/test/server";

import {
  purgeExpiredIncidentDrafts,
  useIncidentDraftStore,
} from "./draft-store";
import { enqueueIncident } from "./enqueue-incident";
import { MyIncidentsScreen } from "./my-incidents-screen";
import { useIncidentDraftPurge } from "./use-incident-draft-purge";

jest.mock("expo-router", () => ({
  useRouter: () => ({
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: () => true,
    replace: jest.fn(),
  }),
}));

jest.mock("@/uploads/read-file", () => ({
  readFile: jest.fn(async (uri: string) => {
    const { files: disk } = jest.requireActual("@/test/file-system-double");
    const content = disk.get(uri);
    if (content === undefined)
      throw new Error(`The file ${uri} does not exist`);
    return { body: new Blob([content]), sizeBytes: content.length };
  }),
}));

const DRIVER = driverAccountFixture.id;
const FOLDER = `file:///documents/incidents/${DRIVER}/r1/`;
const PHOTO_URI = `${FOLDER}1.jpg`;
const DAY_MS = 86_400_000;
const REJECTION = "The order is not assigned to you";

function Harness(): React.JSX.Element {
  useIncidentDraftPurge();
  return (
    <>
      <QueueDrainHost />
      <MyIncidentsScreen />
    </>
  );
}

const drafts = () => useIncidentDraftStore.getState().drafts;
const queuedKinds = () =>
  useQueueStore.getState().actions.map((action) => action.kind);

async function renderApp(): Promise<void> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  client.setQueryData(CURRENT_ACCOUNT_KEY, driverAccountFixture);
  await render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  onlineManager.setOnline(true);
  useQueueStore.setState({ actions: [], notices: [] });
  useIncidentDraftStore.setState({ drafts: {}, openDraftId: null });
  directories.add(FOLDER);
  files.set(PHOTO_URI, "photo-bytes");
  server.use(
    http.get(apiUrl("/incidents"), () => HttpResponse.json(incidentPage([]))),
    http.post(apiUrl("/incidents/upload-url"), () =>
      HttpResponse.json(
        {
          uploadUrl: INCIDENT_UPLOAD_URL,
          fileKey: "incidents/key-1",
          expiresInSeconds: 900,
        },
        { status: 201 },
      ),
    ),
    http.put(
      INCIDENT_UPLOAD_URL,
      () => new HttpResponse(null, { status: 200 }),
    ),
    http.post(apiUrl("/incidents"), () =>
      HttpResponse.json(
        { statusCode: 403, message: REJECTION, error: "Forbidden" },
        { status: 403 },
      ),
    ),
  );
});

// Un incidente con la orden X en la cola, junto a un cambio de estado de X que
// el back todavía no vio. Sin red, para que nada salga antes de render.
function queueIncidentAndStatus(): void {
  useQueueStore.getState().add({
    id: "status-1",
    kind: "order-status",
    driverId: DRIVER,
    orderId: "order-x",
    status: "AT_PICKUP",
    createdAt: "2026-11-30T23:00:00.000Z",
    attempts: 0,
  });
  enqueueIncident(
    {
      orderId: "order-x",
      body: {
        title: "Gate locked at Braeside",
        reason: "SITE_ACCESS_DENIED",
        description: "Nobody answering at the gate.",
        orderId: "order-x",
      },
      files: [
        {
          uri: PHOTO_URI,
          name: "gate.jpg",
          mimeType: "image/jpeg",
          sizeBytes: 11,
          fileKey: null,
        },
      ],
    },
    { driverId: DRIVER, id: "r1" },
  );
}

async function rejectIncident(): Promise<void> {
  onlineManager.setOnline(false);
  queueIncidentAndStatus();
  await renderApp();
  await screen.findByText("Pending sync", { exact: false });
  // El cambio de estado de X no se manda: se atiende en su propio carril.
  server.use(
    http.post(apiUrl("/orders/order-x/status"), () =>
      HttpResponse.json({}, { status: 503 }),
    ),
  );
  await act(async () => onlineManager.setOnline(true));
  await screen.findByText("Not sent");
}

describe("a queued incident the back rejects", () => {
  it("leaves the queue as a draft with its evidence and shows the notice", async () => {
    await rejectIncident();

    expect(queuedKinds()).not.toContain("incident");
    expect(drafts().r1).toMatchObject({
      message: REJECTION,
      form: expect.objectContaining({ title: "Gate locked at Braeside" }),
      evidence: [expect.objectContaining({ uri: PHOTO_URI })],
    });
    expect(files.has(PHOTO_URI)).toBe(true);
    expect(await screen.findByText(new RegExp(REJECTION))).toBeOnTheScreen();
  });

  it("does not take the status change of the order out of the queue", async () => {
    await rejectIncident();

    expect(queuedKinds()).toEqual(["order-status"]);
  });

  it("is still there after the drafts are read again from disk", async () => {
    await rejectIncident();
    const before = drafts().r1;

    useIncidentDraftStore.setState({ drafts: {} });
    await useIncidentDraftStore.persist.rehydrate();

    expect(drafts().r1).toEqual(before);
  });

  it("is still there, with the same deadline, after logging out and in again", async () => {
    await rejectIncident();
    const before = drafts().r1;

    await act(() => endSession(null));
    await act(async () => screen.unmount());
    await renderApp();

    expect(drafts().r1).toEqual(before);
    await waitFor(() =>
      expect(screen.getByText("Deleted in 15 days")).toBeOnTheScreen(),
    );
    expect(files.has(PHOTO_URI)).toBe(true);
  });

  it("deletes itself, with its folder and row, when the app returns after its deadline", async () => {
    await rejectIncident();
    const expiresAt = Date.parse(drafts().r1?.expiresAt ?? "");
    const spy = jest.spyOn(Date, "now").mockReturnValue(expiresAt + DAY_MS);
    let onChange: (status: string) => void = () => undefined;
    jest.spyOn(AppState, "addEventListener").mockImplementation(((
      _event: string,
      listener: (status: string) => void,
    ) => {
      onChange = listener;
      return { remove: () => {} };
    }) as never);
    await act(async () => screen.unmount());
    await renderApp();

    await act(async () => onChange("active"));

    await waitFor(() => expect(drafts().r1).toBeUndefined());
    expect(directories.has(FOLDER)).toBe(false);
    expect(files.has(PHOTO_URI)).toBe(false);
    await waitFor(() =>
      expect(screen.queryByText("Not sent")).not.toBeOnTheScreen(),
    );
    spy.mockRestore();
    jest.restoreAllMocks();
    await purgeExpiredIncidentDrafts(0, { keep: null });
  });
});
