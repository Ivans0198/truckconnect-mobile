import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { useEffect } from "react";

import { endSession } from "@/auth/end-session";
import { CURRENT_ACCOUNT_KEY } from "@/auth/use-current-account";
import { useQueueStore } from "@/offline/queue-store";
import { driverAccountFixture } from "@/test/auth-fixtures";
import { directories, files } from "@/test/file-system-double";
import { incident, incidentPage } from "@/test/incident-fixtures";
import { QueueDrainHost } from "@/test/queue-drain-host";
import { apiUrl, INCIDENT_UPLOAD_URL, server } from "@/test/server";

import { MyIncidentsScreen } from "./my-incidents-screen";
import type { EvidenceFile, IncidentBody } from "./types";
import { useSubmitIncident } from "./use-submit-incident";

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

const BODY: Omit<IncidentBody, "evidence"> = {
  title: "Gate locked at Braeside",
  reason: "SITE_ACCESS_DENIED",
  description: "Nobody answering at the gate.",
};
const photo = (name: string): EvidenceFile => ({
  uri: `file:///cache/${name}`,
  name,
  mimeType: "image/jpeg",
  sizeBytes: 5,
});
const ONE = photo("one.jpg");
const TWO = photo("two.jpg");

const reporter: { submit: (evidence: EvidenceFile[]) => Promise<unknown> } = {
  submit: async () => undefined,
};
let registerStatus: number;
let calls: string[];
let registered: unknown[];
let listed: ReturnType<typeof incident>[];

function Harness(): React.JSX.Element {
  const { submit } = useSubmitIncident();
  useEffect(() => {
    reporter.submit = (evidence) => submit(BODY, evidence);
  }, [submit]);
  return (
    <>
      <QueueDrainHost />
      <MyIncidentsScreen />
    </>
  );
}

const queued = () =>
  useQueueStore
    .getState()
    .actions.flatMap((action) => (action.kind === "incident" ? [action] : []));
const incidentFolders = () =>
  [...directories].filter((uri) => uri.includes("/incidents/"));

beforeEach(() => {
  onlineManager.setOnline(true);
  useQueueStore.setState({ actions: [], notices: [] });
  registerStatus = 201;
  calls = [];
  registered = [];
  listed = [];
  files.set(ONE.uri, "one-bytes");
  files.set(TWO.uri, "two-bytes");
  server.use(
    http.get(apiUrl("/incidents"), () =>
      HttpResponse.json(incidentPage(listed)),
    ),
    http.post(apiUrl("/incidents/upload-url"), () => {
      calls.push("upload-url");
      return HttpResponse.json(
        {
          uploadUrl: INCIDENT_UPLOAD_URL,
          fileKey: `incidents/key-${calls.length}`,
          expiresInSeconds: 900,
        },
        { status: 201 },
      );
    }),
    http.put(INCIDENT_UPLOAD_URL, () => {
      calls.push("put");
      return new HttpResponse(null, { status: 200 });
    }),
    http.post(apiUrl("/incidents"), async ({ request }) => {
      calls.push("register");
      if (registerStatus !== 201) {
        return HttpResponse.json({ message: "x" }, { status: registerStatus });
      }
      registered.push(await request.json());
      const created = incident({ id: "inc-new", title: BODY.title });
      listed = [created];
      return HttpResponse.json(created, { status: 201 });
    }),
  );
});

afterEach(() => onlineManager.setOnline(true));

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

async function submitOffline(evidence: EvidenceFile[]): Promise<void> {
  await renderApp();
  await screen.findByText("No incidents yet");
  await act(async () => onlineManager.setOnline(false));
  await act(async () => {
    await reporter.submit(evidence);
  });
  await screen.findByText("Pending sync");
}

const goBackOnline = () => act(async () => onlineManager.setOnline(true));

describe("an incident reported without a connection", () => {
  it("sends it when the network returns: uploads, registers, clears Pending sync and deletes the files", async () => {
    await submitOffline([ONE, TWO]);
    expect(calls).toEqual([]);
    expect(incidentFolders()).toHaveLength(1);

    await goBackOnline();

    await waitFor(() => expect(queued()).toEqual([]));
    expect(calls).toEqual([
      "upload-url",
      "put",
      "upload-url",
      "put",
      "register",
    ]);
    expect(registered).toEqual([
      expect.objectContaining({
        evidence: [
          expect.objectContaining({ fileKey: "incidents/key-1" }),
          expect.objectContaining({ fileKey: "incidents/key-3" }),
        ],
      }),
    ]);
    await waitFor(() =>
      expect(screen.queryByText("Pending sync")).not.toBeOnTheScreen(),
    );
    expect(await screen.findByText("Open")).toBeOnTheScreen();
    expect(incidentFolders()).toEqual([]);
  });

  it("uploads only the files without a key and does not upload again after a failed register", async () => {
    await submitOffline([ONE, TWO]);
    registerStatus = 503;

    await goBackOnline();
    await waitFor(() =>
      expect(calls.filter((c) => c === "register")).toHaveLength(1),
    );
    await waitFor(() =>
      expect(queued()[0]?.files.every((f) => f.fileKey)).toBe(true),
    );
    expect(calls.filter((call) => call === "put")).toHaveLength(2);

    calls = [];
    registerStatus = 201;
    await act(async () => onlineManager.setOnline(false));
    await goBackOnline();

    await waitFor(() => expect(queued()).toEqual([]));
    expect(calls).toEqual(["register"]);
  });

  it("is still queued, with its files, after the queue is read again from disk", async () => {
    await submitOffline([ONE]);
    const [before] = queued();

    useQueueStore.setState({ actions: [] });
    await useQueueStore.persist.rehydrate();

    expect(queued()).toEqual([before]);
    expect(incidentFolders()).toHaveLength(1);
    await goBackOnline();
    await waitFor(() => expect(queued()).toEqual([]));
  });

  it("is still queued after logging out, and goes out when the same account signs in again", async () => {
    await submitOffline([ONE]);

    await act(() => endSession(null));
    await act(async () => screen.unmount());

    expect(queued()).toHaveLength(1);
    expect(incidentFolders()).toHaveLength(1);
    await renderApp();
    expect(await screen.findByText("Pending sync")).toBeOnTheScreen();
    await goBackOnline();
    await waitFor(() => expect(queued()).toEqual([]));
    expect(registered).toHaveLength(1);
  });
});
