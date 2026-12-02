import { QueryClient } from "@tanstack/react-query";

import { ApiFailure, type ApiFailureKind } from "./api-failure";
import { queryClient } from "./query-client";

const retry = queryClient.getDefaultOptions().queries?.retry as (
  failures: number,
  error: Error,
) => boolean;

describe("queryClient retry", () => {
  it("is the app's QueryClient", () => {
    expect(queryClient).toBeInstanceOf(QueryClient);
  });

  it.each<ApiFailureKind>(["forbidden", "not-found", "rejected"])(
    "does not retry %s",
    (kind) => {
      expect(retry(0, new ApiFailure(kind, 400))).toBe(false);
    },
  );

  it.each<ApiFailureKind>(["server", "rate-limited", "offline"])(
    "retries %s up to the limit",
    (kind) => {
      const failure = new ApiFailure(
        kind,
        kind === "offline" ? undefined : 500,
      );
      expect(retry(0, failure)).toBe(true);
      expect(retry(2, failure)).toBe(true);
      expect(retry(3, failure)).toBe(false);
    },
  );

  it("retries an error that is not an ApiFailure up to the limit", () => {
    expect(retry(1, new Error("boom"))).toBe(true);
    expect(retry(3, new Error("boom"))).toBe(false);
  });
});
