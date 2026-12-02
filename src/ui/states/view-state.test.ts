import { ApiFailure } from "@/api/api-failure";

import {
  combineSections,
  type QueryLike,
  type ViewState,
  viewStateOf,
} from "./view-state";

const server = new ApiFailure("server", 500);

function query(overrides: Partial<QueryLike<string[]>>): QueryLike<string[]> {
  return {
    data: undefined,
    error: null,
    status: "pending",
    fetchStatus: "fetching",
    ...overrides,
  };
}

const isEmpty = (data: string[]): boolean => data.length === 0;

describe("viewStateOf", () => {
  it("is loading on the first load", () => {
    expect(viewStateOf(query({}), isEmpty)).toEqual({ status: "loading" });
  });

  it("is empty when the request succeeds with no items", () => {
    expect(
      viewStateOf(query({ status: "success", data: [] }), isEmpty),
    ).toEqual({ status: "empty" });
  });

  it("is ready with the data", () => {
    expect(
      viewStateOf(query({ status: "success", data: ["a"] }), isEmpty),
    ).toEqual({ status: "ready", data: ["a"] });
  });

  it("is an error with its ApiFailure when the first load fails", () => {
    expect(
      viewStateOf(query({ status: "error", error: server }), isEmpty),
    ).toEqual({ status: "error", failure: server });
  });

  it("classifies a thrown value that is not an ApiFailure as offline", () => {
    const state = viewStateOf(
      query({
        status: "error",
        error: new TypeError("Network request failed"),
      }),
      isEmpty,
    );

    expect(state).toMatchObject({
      status: "error",
      failure: { kind: "offline" },
    });
  });

  it("is an offline error when the query is paused without data", () => {
    const state = viewStateOf(query({ fetchStatus: "paused" }), isEmpty);

    expect(state).toMatchObject({
      status: "error",
      failure: { kind: "offline" },
    });
  });

  it("stays ready with a staleFailure when a reload fails with data shown", () => {
    expect(
      viewStateOf(
        query({ status: "error", data: ["a"], error: server }),
        isEmpty,
      ),
    ).toEqual({ status: "ready", data: ["a"], staleFailure: server });
  });

  it("clears the staleFailure when the reload succeeds", () => {
    expect(
      viewStateOf(query({ status: "success", data: ["a"] }), isEmpty),
    ).not.toHaveProperty("staleFailure");
  });
});

describe("combineSections", () => {
  const error: ViewState<string> = { status: "error", failure: server };
  const ready: ViewState<string> = { status: "ready", data: "x" };
  const loading: ViewState<string> = { status: "loading" };

  it("gives a single error when every section failed", () => {
    expect(combineSections([error, error])).toEqual({
      status: "error",
      failure: server,
    });
  });

  it("returns null when only some sections failed, so each keeps its own", () => {
    expect(combineSections([error, ready, loading])).toBeNull();
  });

  it("returns null when none failed", () => {
    expect(combineSections([ready, loading])).toBeNull();
  });

  it("returns null with no sections", () => {
    expect(combineSections([])).toBeNull();
  });
});
