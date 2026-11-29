import * as Location from "expo-location";

import { setLocationPermission } from "@/test/native-doubles";

import {
  getLocationPermission,
  requestLocationPermissions,
} from "./permissions";

beforeEach(() => jest.clearAllMocks());

describe("getLocationPermission", () => {
  it.each(["undetermined", "granted", "denied"] as const)(
    "reports %s from the foreground permission",
    async (status) => {
      setLocationPermission(status);

      expect(await getLocationPermission()).toBe(status);
    },
  );
});

describe("requestLocationPermissions", () => {
  it("asks for the foreground permission and then the background one", async () => {
    setLocationPermission("granted");

    await requestLocationPermissions();

    const foreground = jest.mocked(Location.requestForegroundPermissionsAsync);
    const background = jest.mocked(Location.requestBackgroundPermissionsAsync);
    expect(foreground).toHaveBeenCalledTimes(1);
    expect(background).toHaveBeenCalledTimes(1);
    expect(foreground.mock.invocationCallOrder[0]).toBeLessThan(
      background.mock.invocationCallOrder[0] as number,
    );
  });

  it("reports granted when both were granted", async () => {
    setLocationPermission("granted");

    expect(await requestLocationPermissions()).toBe("granted");
  });

  it("does not ask for the background permission when the foreground one is denied", async () => {
    setLocationPermission("denied");

    const result = await requestLocationPermissions();

    expect(result).toBe("denied");
    expect(
      jest.mocked(Location.requestBackgroundPermissionsAsync),
    ).not.toHaveBeenCalled();
  });

  it("keeps going when the background permission is denied", async () => {
    setLocationPermission("granted", "denied");

    expect(await requestLocationPermissions()).toBe("denied");
  });

  it("reports denied instead of throwing when the system call fails", async () => {
    jest
      .mocked(Location.requestForegroundPermissionsAsync)
      .mockRejectedValueOnce(new Error("no activity"));

    expect(await requestLocationPermissions()).toBe("denied");
  });
});
