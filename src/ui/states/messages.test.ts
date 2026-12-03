import { ApiFailure } from "@/api/api-failure";

import {
  loadErrorMessage,
  loadingLabel,
  reasonFor,
  RETRY_LABEL,
} from "./messages";

describe("loadErrorMessage", () => {
  it.each([
    ["offline", undefined, "No signal. Check your connection."],
    ["server", 500, "TruckConnect did not respond. Try again in a moment."],
    ["forbidden", 403, "Your account cannot see this. Contact the office."],
    ["rate-limited", 429, "Too many tries. Wait a moment, then try again."],
    [
      "rejected",
      400,
      "Something in the request was not accepted. Contact the office.",
    ],
  ] as const)("explains a %s failure", (kind, status, reason) => {
    expect(loadErrorMessage("your hours", new ApiFailure(kind, status))).toBe(
      `Could not load your hours. ${reason}`,
    );
  });

  it("uses the text the screen passes for a not-found failure", () => {
    const failure = new ApiFailure("not-found", 404);

    expect(
      loadErrorMessage("this order", failure, "This order is no longer yours."),
    ).toBe("Could not load this order. This order is no longer yours.");
  });

  it("has a neutral reason for not-found when the screen gives none", () => {
    expect(
      loadErrorMessage("this order", new ApiFailure("not-found", 404)),
    ).toBe("Could not load this order. It is no longer available.");
  });
});

describe("shared labels", () => {
  it("names the retry button", () => {
    expect(RETRY_LABEL).toBe("Try again");
  });

  it("labels a loading state", () => {
    expect(loadingLabel("your hours")).toBe("Loading your hours");
  });
});

describe("reasonFor", () => {
  it("gives the second sentence of a kind, the same one loadErrorMessage uses", () => {
    expect(reasonFor("offline")).toBe("No signal. Check your connection.");
    expect(loadErrorMessage("your hours", new ApiFailure("server", 500))).toBe(
      `Could not load your hours. ${reasonFor("server")}`,
    );
  });
});
