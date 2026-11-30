import { http, HttpResponse } from "msw";

import { apiUrl, server } from "@/test/server";
import {
  emitLocations,
  fix as fakeFix,
  setBatteryLevel,
  state,
  type FakeFix,
} from "@/test/native-doubles";

import { TRACKING_TASK } from "./fixes";
import { defineTrackingTask } from "./location-task";
import { readPending } from "./pending-fix";
import { startTracking, stopTracking } from "./tracking";

const ORDER = { id: "order-1", orderNumber: "TC-1001" };
const BASE = Date.UTC(2026, 10, 27, 1, 0);

function fixAt(offsetMs: number, lat = -37.8, lng = 144.9): FakeFix {
  return { ...fakeFix(lat, lng), timestamp: BASE + offsetMs };
}

type Served = { bodies: unknown[] };

function serveTracking(status = 201): Served {
  const served: Served = { bodies: [] };
  server.use(
    http.post(apiUrl("/tracking/location"), async ({ request }) => {
      served.bodies.push(await request.json());
      return status < 300
        ? new HttpResponse(null, { status })
        : HttpResponse.json({ message: "no" }, { status });
    }),
  );
  return served;
}

function goOffline(): void {
  server.use(
    http.post(apiUrl("/tracking/location"), () => HttpResponse.error()),
  );
}

beforeEach(async () => {
  await stopTracking();
  defineTrackingTask();
  await startTracking(ORDER);
});

describe("the tracking task", () => {
  it("sends one POST with the newest fix of an unordered batch", async () => {
    const served = serveTracking();

    await emitLocations(TRACKING_TASK, [
      fixAt(20_000, -37.1, 144.1),
      fixAt(90_000, -37.3, 144.3),
      fixAt(40_000, -37.2, 144.2),
    ]);

    expect(served.bodies).toEqual([
      expect.objectContaining({ lat: -37.3, lng: 144.3 }),
    ]);
  });

  it("sends no null fields and the battery as 0-100", async () => {
    setBatteryLevel(0.8);
    const served = serveTracking();
    const withNulls: FakeFix = {
      ...fixAt(0),
      coords: { ...fixAt(0).coords, speed: null, heading: null },
    };

    await emitLocations(TRACKING_TASK, [withNulls]);

    expect(served.bodies).toEqual([
      { lat: -37.8, lng: 144.9, accuracy: 10, batteryLevel: 80 },
    ]);
  });

  it("keeps only the newest fix while offline, each replacing the last", async () => {
    goOffline();

    await emitLocations(TRACKING_TASK, [fixAt(0, -37.1, 144.1)]);
    await emitLocations(TRACKING_TASK, [fixAt(15_000, -37.2, 144.2)]);

    expect(await readPending()).toMatchObject({
      payload: { lat: -37.2, lng: 144.2 },
      capturedAt: BASE + 15_000,
    });
  });

  it("keeps the fix when the server fails", async () => {
    serveTracking(503);

    await emitLocations(TRACKING_TASK, [fixAt(0)]);

    expect(await readPending()).toMatchObject({ payload: { lat: -37.8 } });
  });

  it("replaces the pending fix by the next delivery and clears it once sent", async () => {
    goOffline();
    await emitLocations(TRACKING_TASK, [fixAt(0, -37.1, 144.1)]);
    const served = serveTracking();

    await emitLocations(TRACKING_TASK, [fixAt(15_000, -37.2, 144.2)]);

    expect(served.bodies).toEqual([
      expect.objectContaining({ lat: -37.2, lng: 144.2 }),
    ]);
    expect(await readPending()).toBeNull();
  });

  it("does not send a delivery older than one already handled", async () => {
    const served = serveTracking();
    await emitLocations(TRACKING_TASK, [fixAt(60_000, -37.6, 144.6)]);

    await emitLocations(TRACKING_TASK, [fixAt(30_000, -37.3, 144.3)]);

    expect(served.bodies).toEqual([
      expect.objectContaining({ lat: -37.6, lng: 144.6 }),
    ]);
  });

  it("logs a 4xx and does not keep it for a retry", async () => {
    serveTracking(422);
    const log = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await emitLocations(TRACKING_TASK, [fixAt(0)]);

    expect(log).toHaveBeenCalled();
    expect(await readPending()).toBeNull();
    log.mockRestore();
  });

  it("does not keep a fix that fails after tracking stopped", async () => {
    goOffline();
    const delivery = emitLocations(TRACKING_TASK, [fixAt(0)]);
    await stopTracking();
    await delivery;

    expect(await readPending()).toBeNull();
  });

  it("ignores an empty delivery and a delivery with an error", async () => {
    const served = serveTracking();
    const log = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await emitLocations(TRACKING_TASK, []);
    await state.tasks.get(TRACKING_TASK)?.({
      data: { locations: [] },
      error: new Error("location unavailable"),
    });

    expect(served.bodies).toEqual([]);
    log.mockRestore();
  });
});
