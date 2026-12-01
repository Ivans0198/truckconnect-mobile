import { onlineManager } from "@tanstack/react-query";
import { act, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { useIncidentDraftStore } from "@/incidents/draft-store";
import { driverAccountFixture } from "@/test/auth-fixtures";
import { directories, files } from "@/test/file-system-double";
import { incident } from "@/test/incident-fixtures";
import { queuedIncident } from "@/test/queue-fixtures";
import { enRoutePickupOrder } from "@/test/order-fixtures";
import { QueueDrainHost } from "@/test/queue-drain-host";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

import { enqueue, useQueueStore } from "./queue-store";

const status = {
  kind: "order-status",
  orderId: enRoutePickupOrder.id,
  status: "AT_PICKUP",
} as const;

function serveStatus(): string[] {
  const sent: string[] = [];
  server.use(
    http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
      sent.push(((await request.json()) as { status: string }).status);
      return HttpResponse.json({ ...enRoutePickupOrder, status: "AT_PICKUP" });
    }),
  );
  return sent;
}

afterEach(() => onlineManager.setOnline(true));

describe("useQueueDrain", () => {
  it("sends what was left pending when the same driver is signed in", async () => {
    const sent = serveStatus();
    enqueue(status, driverAccountFixture.id);

    await renderWithQuery(<QueueDrainHost />);

    await waitFor(() => expect(sent).toEqual(["AT_PICKUP"]));
    await waitFor(() => expect(useQueueStore.getState().actions).toEqual([]));
  });

  it("does not send the changes of another driver with this session", async () => {
    const sent = serveStatus();
    const theirs = enqueue(status, "another-driver");

    await renderWithQuery(<QueueDrainHost />);
    await waitFor(() => expect(onlineManager.isOnline()).toBe(true));
    await act(async () => Promise.resolve());

    expect(sent).toEqual([]);
    expect(useQueueStore.getState().actions).toEqual([theirs]);
  });

  it("sends a change as soon as it is queued", async () => {
    const sent = serveStatus();
    await renderWithQuery(<QueueDrainHost />);
    await waitFor(() => expect(onlineManager.isOnline()).toBe(true));

    await act(async () => {
      enqueue(status, driverAccountFixture.id);
    });

    await waitFor(() => expect(sent).toEqual(["AT_PICKUP"]));
  });

  it("waits while there is no signal and sends when it comes back", async () => {
    const sent = serveStatus();
    await act(async () => onlineManager.setOnline(false));
    enqueue(status, driverAccountFixture.id);
    await renderWithQuery(<QueueDrainHost />);
    await act(async () => Promise.resolve());
    expect(sent).toEqual([]);

    await act(async () => onlineManager.setOnline(true));

    await waitFor(() => expect(sent).toEqual(["AT_PICKUP"]));
  });
});

describe("useQueueDrain with incidents", () => {
  const FOLDER = `file:///documents/incidents/${driverAccountFixture.id}/report-1/`;

  function queueIncident(overrides: Parameters<typeof queuedIncident>[0] = {}) {
    const action = queuedIncident({
      id: "report-1",
      driverId: driverAccountFixture.id,
      files: [],
      ...overrides,
    });
    useQueueStore.setState({ actions: [action], notices: [] });
    return action;
  }

  it("sends a queued incident, takes it out and deletes its folder", async () => {
    directories.add(FOLDER);
    files.set(`${FOLDER}note.txt`, "x");
    server.use(
      http.post(apiUrl("/incidents"), () =>
        HttpResponse.json(incident({ id: "inc-1" }), { status: 201 }),
      ),
    );
    queueIncident();

    await renderWithQuery(<QueueDrainHost />);

    await waitFor(() => expect(useQueueStore.getState().actions).toEqual([]));
    expect(files.has(`${FOLDER}note.txt`)).toBe(false);
  });

  it("turns a rejected incident into a draft and a notice, keeping its folder and the order's changes", async () => {
    directories.add(FOLDER);
    files.set(`${FOLDER}note.txt`, "x");
    server.use(
      http.post(apiUrl("/incidents"), () =>
        HttpResponse.json(
          { statusCode: 400, message: "Not valid", error: "x" },
          { status: 400 },
        ),
      ),
    );
    const sent = serveStatus();
    const incidentAction = queueIncident({ orderId: enRoutePickupOrder.id });
    useQueueStore.getState().add({
      id: "status-1",
      driverId: driverAccountFixture.id,
      createdAt: new Date(Date.now() + 1_000).toISOString(),
      attempts: 0,
      ...status,
    });

    await renderWithQuery(<QueueDrainHost />);

    await waitFor(() =>
      expect(
        useIncidentDraftStore.getState().drafts[incidentAction.id],
      ).toMatchObject({ message: "Not valid" }),
    );
    await waitFor(() => expect(sent).toEqual(["AT_PICKUP"]));
    expect(useQueueStore.getState().notices).toEqual([
      expect.objectContaining({
        subject: "incident",
        draftId: incidentAction.id,
      }),
    ]);
    expect(files.has(`${FOLDER}note.txt`)).toBe(true);
  });
});
