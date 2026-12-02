import {
  ApiFailure,
  failureFromResponse,
  failureFromThrown,
  unwrapResponse,
  type ApiFailureKind,
} from "./api-failure";

const responseWith = (status: number): Response =>
  new Response(null, { status });

describe("failureFromResponse", () => {
  it.each<[number, ApiFailureKind]>([
    [400, "rejected"],
    [403, "forbidden"],
    [404, "not-found"],
    [429, "rate-limited"],
    [500, "server"],
    [503, "server"],
    [409, "server"],
    [302, "server"],
  ])("classifies %i as %s", (status, kind) => {
    const failure = failureFromResponse(responseWith(status));
    expect(failure).toBeInstanceOf(ApiFailure);
    expect(failure.kind).toBe(kind);
    expect(failure.status).toBe(status);
  });
});

describe("failureFromThrown", () => {
  it("classifies a fetch TypeError as offline, without status", () => {
    const failure = failureFromThrown(new TypeError("Network request failed"));
    expect(failure.kind).toBe("offline");
    expect(failure.status).toBeUndefined();
  });

  it("returns an ApiFailure unchanged", () => {
    const original = failureFromResponse(responseWith(403));
    expect(failureFromThrown(original)).toBe(original);
  });
});

describe("isRetryable", () => {
  it.each<[ApiFailureKind, boolean]>([
    ["forbidden", false],
    ["not-found", false],
    ["rejected", false],
    ["offline", true],
    ["server", true],
    ["rate-limited", true],
  ])("is false/true per kind: %s -> %s", (kind, retryable) => {
    expect(new ApiFailure(kind, undefined).isRetryable).toBe(retryable);
  });
});

describe("unwrapResponse", () => {
  it("returns data for a 2xx", async () => {
    const data = { ok: true };
    await expect(
      unwrapResponse(Promise.resolve({ data, response: responseWith(200) })),
    ).resolves.toBe(data);
  });

  it("throws an ApiFailure for a non-2xx", async () => {
    await expect(
      unwrapResponse(
        Promise.resolve({ data: undefined, response: responseWith(404) }),
      ),
    ).rejects.toMatchObject({ kind: "not-found", status: 404 });
  });

  it("throws an offline ApiFailure when the request itself rejects", async () => {
    await expect(
      unwrapResponse(Promise.reject(new TypeError("Network request failed"))),
    ).rejects.toMatchObject({ kind: "offline", status: undefined });
  });
});
