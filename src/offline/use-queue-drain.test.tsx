import { onlineManager } from "@tanstack/react-query";
import { act, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { driverAccountFixture } from "@/test/auth-fixtures";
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
