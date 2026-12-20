import * as Location from "expo-location";

import {
  fix,
  movePosition,
  setLastKnownPosition,
  setLocationPermission,
  setLocationServices,
} from "@/test/native-doubles";

import {
  FIRST_FIX_TIMEOUT_MS,
  SERVICES_CHECK_MS,
  watchPosition,
} from "./watch-position";

const HERE = fix(-37.8, 144.78);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function watch() {
  const listener = jest.fn();
  const stop = await watchPosition(listener);
  return { listener, stop };
}

describe("watchPosition", () => {
  it("never opens the system dialog to turn on location", async () => {
    const { stop } = await watch();

    expect(Location.watchPositionAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mayShowUserSettingsDialog: false }),
      expect.any(Function),
    );
    stop();
  });

  it("says nothing while it waits for the first fix", async () => {
    const { listener, stop } = await watch();

    expect(listener).not.toHaveBeenCalled();
    movePosition(HERE);
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ lat: -37.8 }),
    );
    jest.advanceTimersByTime(FIRST_FIX_TIMEOUT_MS);
    expect(listener).not.toHaveBeenLastCalledWith(null);
    stop();
  });

  it("gives up with null when no fix arrives in time", async () => {
    const { listener, stop } = await watch();

    jest.advanceTimersByTime(FIRST_FIX_TIMEOUT_MS);

    expect(listener).toHaveBeenCalledWith(null);
    stop();
  });

  it("drops the position when the phone location is turned off", async () => {
    setLastKnownPosition(HERE);
    const { listener, stop } = await watch();

    setLocationServices(false);
    await jest.advanceTimersByTimeAsync(SERVICES_CHECK_MS);

    expect(listener).toHaveBeenLastCalledWith(null);
    stop();
  });

  it("ignores the stored position while the phone location is off", async () => {
    setLocationServices(false);
    setLastKnownPosition(HERE);

    const { listener, stop } = await watch();

    expect(listener).toHaveBeenLastCalledWith(null);
    stop();
  });

  it("reports that the permission was never asked", async () => {
    setLocationPermission("undetermined");

    const { listener } = await watch();

    expect(listener).toHaveBeenCalledWith("undetermined");
  });
});
