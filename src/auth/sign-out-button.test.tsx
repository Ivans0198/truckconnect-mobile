import {
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";

import { enqueue, useQueueStore } from "@/offline/queue-store";
import { driverAccountFixture, tokensFixture } from "@/test/auth-fixtures";
import { renderWithQuery } from "@/test/render";

import { useSessionStore } from "./session-store";
import { SignOutButton } from "./sign-out-button";
import { readStoredTokens, saveAccount, saveTokens } from "./token-storage";

const getSession = () => useSessionStore.getState().session;

const pressInDialog = (name: string) =>
  fireEvent.press(
    within(screen.getByTestId("confirm-dialog")).getByRole("button", { name }),
  );

describe("SignOutButton", () => {
  beforeEach(async () => {
    await saveTokens(tokensFixture);
    await saveAccount(driverAccountFixture);
    useSessionStore.getState().signIn();
  });

  it("asks for confirmation before doing anything", async () => {
    await renderWithQuery(<SignOutButton />);

    await fireEvent.press(screen.getByRole("button", { name: "Log out" }));

    expect(screen.getByText("Log out?")).toBeTruthy();
    expect(getSession()).toEqual({ status: "signedIn" });
  });

  it("signs out once the driver confirms", async () => {
    await renderWithQuery(<SignOutButton />);
    await fireEvent.press(screen.getByRole("button", { name: "Log out" }));

    await pressInDialog("Log out");

    await waitFor(() =>
      expect(getSession()).toEqual({ status: "signedOut", reason: null }),
    );
    expect(await readStoredTokens()).toBeNull();
  });

  it("changes nothing when the driver cancels", async () => {
    await renderWithQuery(<SignOutButton />);
    await fireEvent.press(screen.getByRole("button", { name: "Log out" }));

    await pressInDialog("Cancel");

    expect(screen.queryByText("Log out?")).toBeNull();
    expect(getSession()).toEqual({ status: "signedIn" });
    expect(await readStoredTokens()).toEqual(tokensFixture);
  });

  describe("with changes that have not synced", () => {
    const status = {
      kind: "order-status",
      orderId: "order-1",
      status: "AT_PICKUP",
    } as const;

    it("says how many changes have not synced yet", async () => {
      enqueue(status, driverAccountFixture.id);
      enqueue({ ...status, status: "LOADING" }, driverAccountFixture.id);
      await renderWithQuery(<SignOutButton />);

      await fireEvent.press(
        await screen.findByRole("button", { name: "Log out" }),
      );

      expect(
        await screen.findByText(/2 changes haven't synced yet/),
      ).toBeTruthy();
    });

    it("says it in the singular for one change", async () => {
      enqueue(status, driverAccountFixture.id);
      await renderWithQuery(<SignOutButton />);

      await fireEvent.press(
        await screen.findByRole("button", { name: "Log out" }),
      );

      expect(
        await screen.findByText(/1 change hasn't synced yet/),
      ).toBeTruthy();
    });

    it("does not count the changes of another driver", async () => {
      enqueue(status, driverAccountFixture.id);
      enqueue(status, "another-driver");
      await renderWithQuery(<SignOutButton />);

      await fireEvent.press(
        await screen.findByRole("button", { name: "Log out" }),
      );

      expect(
        await screen.findByText(/1 change hasn't synced yet/),
      ).toBeTruthy();
    });

    it("keeps the changes in the queue when the driver signs out", async () => {
      enqueue(status, driverAccountFixture.id);
      await renderWithQuery(<SignOutButton />);
      await fireEvent.press(
        await screen.findByRole("button", { name: "Log out" }),
      );

      await pressInDialog("Log out");

      await waitFor(() =>
        expect(getSession()).toEqual({ status: "signedOut", reason: null }),
      );
      expect(useQueueStore.getState().actions).toHaveLength(1);
    });
  });
});
