import * as Battery from "expo-battery";
import * as Location from "expo-location";
import * as Network from "expo-network";
import * as TaskManager from "expo-task-manager";

import {
  emitLocations,
  fix,
  setBatteryLevel,
  setLastKnownPosition,
  setLocationPermission,
  setNetwork,
} from "./native-doubles";

describe("native doubles", () => {
  it("answers the permissions each test sets", async () => {
    setLocationPermission("granted", "denied");

    expect((await Location.getForegroundPermissionsAsync()).granted).toBe(true);
    expect((await Location.getBackgroundPermissionsAsync()).granted).toBe(
      false,
    );
  });

  it("starts from the default state in every test", async () => {
    expect((await Location.getBackgroundPermissionsAsync()).granted).toBe(true);
    expect(await Location.getLastKnownPositionAsync()).toBeNull();
  });

  it("returns the position a test sets", async () => {
    setLastKnownPosition(fix(-37.8, 144.9));

    expect((await Location.getLastKnownPositionAsync())?.coords.latitude).toBe(
      -37.8,
    );
  });

  it("delivers locations to the task a module defined", async () => {
    const seen: number[] = [];
    TaskManager.defineTask("t", async ({ data }: { data: unknown }) => {
      seen.push((data as { locations: unknown[] }).locations.length);
    });

    await emitLocations("t", [fix(1, 2), fix(3, 4)]);

    expect(seen).toEqual([2]);
  });

  it("tells network listeners when the connection changes", async () => {
    const states: boolean[] = [];
    Network.addNetworkStateListener((next) => states.push(!!next.isConnected));

    setNetwork({ isConnected: false, isInternetReachable: false });

    expect(states).toEqual([false]);
    expect((await Network.getNetworkStateAsync()).isConnected).toBe(false);
  });

  it("reports the battery level a test sets", async () => {
    setBatteryLevel(0.25);

    expect(await Battery.getBatteryLevelAsync()).toBe(0.25);
  });
});
