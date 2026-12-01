import { act, render } from "@testing-library/react-native";
import { AppState } from "react-native";

import { directories, files } from "@/test/file-system-double";

import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { usePurgeExpiredDrafts } from "./use-purge-expired-drafts";

const ORDER = { driverId: "driver-1", orderId: "order-1" };
const FOLDER = "file:///documents/pod/driver-1/order-1/";
const draftOf = () => usePodDraftStore.getState().drafts[draftKeyOf(ORDER)];

function Host(): null {
  usePurgeExpiredDrafts();
  return null;
}

function seed(expiresAt: string | null): void {
  directories.add(FOLDER);
  files.set(`${FOLDER}photo.jpg`, "bytes");
  usePodDraftStore.setState({
    drafts: {
      [draftKeyOf(ORDER)]: {
        ...ORDER,
        step: "confirm",
        photo: null,
        signature: null,
        receiverName: "",
        receiverRole: "",
        notes: "",
        expiresAt,
      },
    },
  });
}

afterEach(() => jest.restoreAllMocks());

describe("usePurgeExpiredDrafts", () => {
  it("deletes an expired draft and its files when the drafts are read", async () => {
    seed("2020-01-01T00:00:00.000Z");

    await render(<Host />);

    await act(async () => Promise.resolve());
    expect(draftOf()).toBeUndefined();
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(false);
  });

  it("keeps a draft that has not expired", async () => {
    seed("2999-01-01T00:00:00.000Z");

    await render(<Host />);

    await act(async () => Promise.resolve());
    expect(draftOf()).toBeDefined();
  });

  it("deletes a draft that expires while the app is open when it comes to the front", async () => {
    let onChange: (status: string) => void = () => {};
    jest.spyOn(AppState, "addEventListener").mockImplementation(((
      _event: string,
      listener: (status: string) => void,
    ) => {
      onChange = listener;
      return { remove: () => {} };
    }) as never);
    await render(<Host />);
    seed(new Date(Date.now() + 1_000).toISOString());
    jest.spyOn(Date, "now").mockReturnValue(Date.now() + 5_000);

    await act(async () => onChange("active"));

    expect(draftOf()).toBeUndefined();
  });
});
