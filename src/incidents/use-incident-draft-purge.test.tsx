import { act, render } from "@testing-library/react-native";
import { AppState } from "react-native";

import { useIncidentDraftStore } from "./draft-store";
import { useIncidentDraftPurge } from "./use-incident-draft-purge";

const mockPurge = jest.fn(async () => {});
jest.mock("./draft-store", () => {
  const actual = jest.requireActual("./draft-store");
  return {
    ...actual,
    purgeExpiredIncidentDrafts: (...args: unknown[]) =>
      (mockPurge as (...a: unknown[]) => Promise<void>)(...args),
  };
});

function Host(): null {
  useIncidentDraftPurge();
  return null;
}

let onChange: (status: string) => void;

beforeEach(() => {
  mockPurge.mockClear();
  useIncidentDraftStore.setState({ drafts: {}, openDraftId: null });
  jest.spyOn(AppState, "addEventListener").mockImplementation(((
    _event: string,
    listener: (status: string) => void,
  ) => {
    onChange = listener;
    return { remove: () => {} };
  }) as never);
});

afterEach(() => jest.restoreAllMocks());

describe("useIncidentDraftPurge", () => {
  it("purges once the drafts are read, with no draft to keep", async () => {
    await render(<Host />);

    expect(mockPurge).toHaveBeenCalledTimes(1);
    expect(mockPurge).toHaveBeenCalledWith(expect.any(Number), {
      keep: null,
    });
  });

  it("purges every time the app comes back to the front, keeping the open draft", async () => {
    await render(<Host />);
    useIncidentDraftStore.setState({ openDraftId: "report-1" });
    mockPurge.mockClear();

    await act(async () => onChange("active"));

    expect(mockPurge).toHaveBeenCalledTimes(1);
    expect(mockPurge).toHaveBeenCalledWith(expect.any(Number), {
      keep: "report-1",
    });
  });

  it("does not purge when the app goes to the background", async () => {
    await render(<Host />);
    mockPurge.mockClear();

    await act(async () => onChange("background"));

    expect(mockPurge).not.toHaveBeenCalled();
  });
});
