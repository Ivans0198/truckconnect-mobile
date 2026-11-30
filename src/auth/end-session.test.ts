import * as Location from "expo-location";

import { queryClient } from "@/api/query-client";
import { driverAccountFixture, tokensFixture } from "@/test/auth-fixtures";
import { readPending, writePending } from "@/tracking/pending-fix";
import { startTracking, stopTracking } from "@/tracking/tracking";

import { endSession } from "./end-session";
import { useSessionStore } from "./session-store";
import {
  readStoredAccount,
  readStoredTokens,
  saveAccount,
  saveTokens,
} from "./token-storage";

describe("endSession", () => {
  beforeEach(async () => {
    await saveTokens(tokensFixture);
    await saveAccount(driverAccountFixture);
    queryClient.setQueryData(["auth", "me"], driverAccountFixture);
    useSessionStore.getState().signIn();
  });

  afterEach(() => queryClient.clear());

  it("deletes the stored tokens and account", async () => {
    await endSession("expired");

    expect(await readStoredTokens()).toBeNull();
    expect(await readStoredAccount()).toBeNull();
  });

  it("clears the Query cache so the next driver sees nothing of this one", async () => {
    await endSession(null);

    expect(queryClient.getQueryData(["auth", "me"])).toBeUndefined();
  });

  it.each(["expired", "inactive", null] as const)(
    "leaves the session signedOut with reason %s",
    async (reason) => {
      await endSession(reason);

      expect(useSessionStore.getState().session).toEqual({
        status: "signedOut",
        reason,
      });
    },
  );
});

describe("endSession and tracking", () => {
  beforeEach(async () => {
    await saveTokens(tokensFixture);
    await saveAccount(driverAccountFixture);
    useSessionStore.getState().signIn();
    await startTracking({ id: "order-1", orderNumber: "TC-1001" });
  });

  afterEach(async () => {
    await stopTracking();
    queryClient.clear();
  });

  it("stops the tracking and drops the pending fix before it deletes the session", async () => {
    await writePending({ lat: 1, lng: 2 }, 1_000);
    let tokensWhenStopped: unknown = "not read";
    (Location.stopLocationUpdatesAsync as jest.Mock).mockImplementationOnce(
      async () => {
        tokensWhenStopped = await readStoredTokens();
      },
    );

    await endSession(null);

    expect(Location.stopLocationUpdatesAsync).toHaveBeenCalled();
    expect(tokensWhenStopped).not.toBeNull();
    expect(await readPending()).toBeNull();
    expect(await readStoredTokens()).toBeNull();
  });

  it("still signs out when the tracking cannot be stopped", async () => {
    (Location.stopLocationUpdatesAsync as jest.Mock).mockRejectedValueOnce(
      new Error("boom"),
    );
    const log = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    await endSession(null);

    expect(await readStoredTokens()).toBeNull();
    expect(useSessionStore.getState().session).toEqual({
      status: "signedOut",
      reason: null,
    });
    log.mockRestore();
  });
});
