import * as Location from "expo-location";
import * as Network from "expo-network";
import { http, HttpResponse } from "msw";

import { apiUrl, server } from "@/test/server";
import {
  emitLocations,
  fix as fakeFix,
  setLastKnownPosition,
  setLocationPermission,
  setNetwork,
  state as nativeState,
} from "@/test/native-doubles";
import { colors } from "@/theme/tokens";

import { TRACKING_TASK } from "./fixes";
import { defineTrackingTask } from "./location-task";
import {
  isTrackingRunning,
  lastKnownLocation,
  startTracking,
  stopTracking,
} from "./tracking";
import { useTrackingState } from "./tracking-state";
import { readPending, writePending } from "./pending-fix";

const ORDER = { id: "order-1", orderNumber: "TC-1001" };
const BASE = Date.UTC(2026, 10, 27, 1, 0);

beforeEach(async () => {
  await stopTracking();
  defineTrackingTask();
  jest.clearAllMocks();
});

describe("startTracking", () => {
  it("starts balanced updates with the foreground service", async () => {
    await startTracking(ORDER);

    expect(Location.startLocationUpdatesAsync).toHaveBeenCalledWith(
      TRACKING_TASK,
      expect.objectContaining({
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 15_000,
        distanceInterval: 50,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: "TruckConnect tracking",
          notificationBody: "Order TC-1001",
          notificationColor: colors.primary,
        },
      }),
    );
    expect(await isTrackingRunning()).toBe(true);
    expect(useTrackingState.getState().orderNumber).toBe("TC-1001");
  });

  it("does nothing without the background permission", async () => {
    setLocationPermission("granted", "denied");

    await startTracking(ORDER);

    expect(Location.startLocationUpdatesAsync).not.toHaveBeenCalled();
    expect(useTrackingState.getState().orderNumber).toBeNull();
  });

  it("does not throw when the system refuses to start", async () => {
    (Location.startLocationUpdatesAsync as jest.Mock).mockRejectedValueOnce(
      new Error("no foreground service"),
    );
    const log = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await expect(startTracking(ORDER)).resolves.toBeUndefined();

    expect(log).toHaveBeenCalled();
    expect(useTrackingState.getState().orderNumber).toBeNull();
  });
});

describe("the mode", () => {
  it("restarts the updates with the stationary options after 5 minutes still", async () => {
    server.use(
      http.post(
        apiUrl("/tracking/location"),
        () => new HttpResponse(null, { status: 201 }),
      ),
    );
    await startTracking(ORDER);
    const base = Date.UTC(2026, 10, 27, 1, 0);

    await emitLocations(TRACKING_TASK, [
      { ...fakeFix(-37.8, 144.9), timestamp: base },
    ]);
    expect(Location.startLocationUpdatesAsync).toHaveBeenCalledTimes(1);
    await emitLocations(TRACKING_TASK, [
      { ...fakeFix(-37.8, 144.9), timestamp: base + 5 * 60_000 },
    ]);

    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledTimes(1);
    expect(Location.startLocationUpdatesAsync).toHaveBeenCalledTimes(2);
    expect(Location.startLocationUpdatesAsync).toHaveBeenLastCalledWith(
      TRACKING_TASK,
      expect.objectContaining({ timeInterval: 120_000 }),
    );

    await emitLocations(TRACKING_TASK, [
      { ...fakeFix(-37.81, 144.9), timestamp: base + 6 * 60_000 },
    ]);

    expect(Location.startLocationUpdatesAsync).toHaveBeenCalledTimes(3);
    expect(Location.startLocationUpdatesAsync).toHaveBeenLastCalledWith(
      TRACKING_TASK,
      expect.objectContaining({ timeInterval: 15_000 }),
    );
  });
});

describe("stopTracking", () => {
  it("stops the updates, clears the notice and drops the pending fix", async () => {
    await startTracking(ORDER);
    await writePending({ lat: 1, lng: 2 }, 1_000);

    await stopTracking();

    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalledWith(
      TRACKING_TASK,
    );
    expect(await isTrackingRunning()).toBe(false);
    expect(await readPending()).toBeNull();
    expect(useTrackingState.getState().orderNumber).toBeNull();
  });

  it("is safe to call when nothing runs", async () => {
    await expect(stopTracking()).resolves.toBeUndefined();
    expect(Location.stopLocationUpdatesAsync).not.toHaveBeenCalled();
  });
});

describe("lastKnownLocation", () => {
  it("is null before any fix", () => {
    expect(lastKnownLocation()).toBeNull();
  });

  it("is the newest fix the task received", async () => {
    server.use(
      http.post(
        apiUrl("/tracking/location"),
        () => new HttpResponse(null, { status: 201 }),
      ),
    );
    await startTracking(ORDER);

    await emitLocations(TRACKING_TASK, [fakeFix(-37.8, 144.9)]);

    expect(lastKnownLocation()).toMatchObject({ lat: -37.8, lng: 144.9 });
  });

  it("falls back to nothing when tracking was stopped", async () => {
    server.use(
      http.post(
        apiUrl("/tracking/location"),
        () => new HttpResponse(null, { status: 201 }),
      ),
    );
    await startTracking(ORDER);
    await emitLocations(TRACKING_TASK, [fakeFix(-37.8, 144.9)]);

    await stopTracking();

    expect(lastKnownLocation()).toBeNull();
  });
});

describe("when the network comes back", () => {
  it("sends the pending fix while tracking runs", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl("/tracking/location"), async ({ request }) => {
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 201 });
      }),
    );
    await startTracking(ORDER);
    await writePending({ lat: -37.8, lng: 144.9 }, 1_000);

    setNetwork({ isConnected: true, isInternetReachable: true });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(bodies).toEqual([{ lat: -37.8, lng: 144.9 }]);
    expect(await readPending()).toBeNull();
  });

  it("does not send a pending fix older than a newer one the system delivered", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.post(apiUrl("/tracking/location"), async ({ request }) => {
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 201 });
      }),
    );
    await startTracking(ORDER);
    await writePending({ lat: -37.1, lng: 144.1 }, BASE + 10_000);
    await emitLocations(TRACKING_TASK, [
      { ...fakeFix(-37.2, 144.2), timestamp: BASE + 20_000 },
    ]);
    bodies.length = 0;
    await writePending({ lat: -37.1, lng: 144.1 }, BASE + 10_000);

    setNetwork({ isConnected: true, isInternetReachable: true });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(bodies).toEqual([]);
    expect(await readPending()).toBeNull();
  });

  it("keeps a newer pending fix that arrived while an older one was being sent", async () => {
    server.use(
      http.post(apiUrl("/tracking/location"), async () => {
        await writePending({ lat: -37.5, lng: 144.5 }, BASE + 30_000);
        return new HttpResponse(null, { status: 201 });
      }),
    );
    await startTracking(ORDER);
    await writePending({ lat: -37.1, lng: 144.1 }, BASE + 10_000);

    setNetwork({ isConnected: true, isInternetReachable: true });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(await readPending()).toMatchObject({ capturedAt: BASE + 30_000 });
  });

  it("stops listening when tracking stops", async () => {
    await startTracking(ORDER);
    await stopTracking();

    expect(nativeState.networkListeners.size).toBe(0);
    expect(Network.addNetworkStateListener).toHaveBeenCalled();
    setLastKnownPosition(null);
  });
});
