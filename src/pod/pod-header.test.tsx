import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { BackHandler, StyleSheet } from "react-native";

import { directories, failingUris, files } from "@/test/file-system-double";
import { photoAndSignatureDraft, photoOnlyDraft } from "@/test/order-fixtures";
import { fontSize, TOUCH_TARGET_MIN } from "@/theme/tokens";

import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { PodHeader } from "./pod-header";
import type { PodStep } from "./types";

const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({
  router: { dismissTo: (...args: unknown[]) => mockDismissTo(...args) },
}));

// Lo que el sistema haría al tocar atrás: llama al último oyente registrado.
type BackListener = () => boolean | null | undefined;
type BackHandlerArgument = (event: never) => boolean | null | undefined;
const backListeners: BackListener[] = [];

beforeEach(() => {
  mockDismissTo.mockClear();
  backListeners.length = 0;
  jest
    .spyOn(BackHandler, "addEventListener")
    .mockImplementation((_event, handler: BackHandlerArgument) => {
      const listener = handler as unknown as BackListener;
      backListeners.push(listener);
      return {
        remove: () => {
          backListeners.splice(backListeners.indexOf(listener), 1);
        },
      };
    });
});
afterEach(() => jest.restoreAllMocks());

const pressAndroidBack = (): boolean | null | undefined =>
  backListeners.at(-1)?.();

const ORDER = { driverId: photoOnlyDraft.driverId, orderId: "order-1" };
const FOLDER = `file:///documents/pod/${ORDER.driverId}/${ORDER.orderId}/`;

async function renderHeader(step: PodStep = "photo") {
  await render(<PodHeader orderNumber="TC-1001" step={step} order={ORDER} />);
}

function seedDraft() {
  usePodDraftStore.setState({
    drafts: {
      [draftKeyOf(ORDER)]: { ...photoOnlyDraft, orderId: ORDER.orderId },
    },
  });
  directories.add(FOLDER);
  files.set(`${FOLDER}photo.jpg`, "bytes");
}

const stepNamed = (name: RegExp) => screen.getByLabelText(name);

describe("PodHeader", () => {
  it("shows the title and the order number", async () => {
    await renderHeader();

    expect(screen.getByText("Complete Delivery")).toBeOnTheScreen();
    expect(screen.getByText("TC-1001")).toBeOnTheScreen();
  });

  it("marks the current step and the ones before it with text", async () => {
    await renderHeader("confirm");

    expect(stepNamed(/^Photo, done/)).toBeOnTheScreen();
    expect(stepNamed(/^Signature, done/)).toBeOnTheScreen();
    expect(stepNamed(/^Confirm, current step/)).toBeOnTheScreen();
    expect(screen.getByText("Photo ✓")).toBeOnTheScreen();
    expect(screen.getByText("Signature ✓")).toBeOnTheScreen();
    expect(screen.queryByText("Confirm ✓")).toBeNull();
  });

  it("has nothing done on the first step and the rest still to do", async () => {
    await renderHeader("photo");

    expect(stepNamed(/^Photo, current step/)).toBeOnTheScreen();
    expect(stepNamed(/^Signature, to do/)).toBeOnTheScreen();
    expect(stepNamed(/^Confirm, to do/)).toBeOnTheScreen();
    expect(screen.queryByText(/✓/)).toBeNull();
  });

  it("makes the close button big enough and the text readable", async () => {
    await renderHeader();

    const close = screen.getByRole("button", { name: "Close" });
    const style = StyleSheet.flatten(close.props.style);
    expect(style.minHeight ?? style.height).toBeGreaterThanOrEqual(
      TOUCH_TARGET_MIN,
    );
    expect(
      StyleSheet.flatten(screen.getByText("Complete Delivery").props.style)
        .fontSize,
    ).toBeGreaterThanOrEqual(fontSize.body);
  });

  it("asks before discarding when the driver taps the X", async () => {
    await renderHeader();

    expect(screen.queryByText("Discard this delivery?")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    expect(screen.getByText("Discard this delivery?")).toBeOnTheScreen();
  });

  it("says nothing was captured when there is no draft", async () => {
    await renderHeader();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    expect(
      screen.getByText("You haven't captured anything yet."),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/will be deleted/)).toBeNull();
  });

  it("says the photo will be deleted when only the photo was taken", async () => {
    seedDraft();
    await renderHeader();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    expect(
      screen.getByText("The photo you took will be deleted."),
    ).toBeOnTheScreen();
  });

  it("says the photo and signature will be deleted when both were captured", async () => {
    usePodDraftStore.setState({
      drafts: {
        [draftKeyOf(ORDER)]: {
          ...photoAndSignatureDraft,
          orderId: ORDER.orderId,
        },
      },
    });
    await renderHeader();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    expect(
      screen.getByText("The photo and signature you captured will be deleted."),
    ).toBeOnTheScreen();
  });

  it("closes the dialog and keeps the draft with Keep editing", async () => {
    seedDraft();
    await renderHeader();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    await fireEvent.press(screen.getByRole("button", { name: "Keep editing" }));

    expect(screen.queryByText("Discard this delivery?")).toBeNull();
    expect(usePodDraftStore.getState().drafts[draftKeyOf(ORDER)]).toBeDefined();
    expect(mockDismissTo).not.toHaveBeenCalled();
  });

  it("deletes the draft and its files and returns to the active order with Discard", async () => {
    seedDraft();
    await renderHeader();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    await fireEvent.press(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() =>
      expect(mockDismissTo).toHaveBeenCalledWith(`/active/${ORDER.orderId}`),
    );
    expect(
      usePodDraftStore.getState().drafts[draftKeyOf(ORDER)],
    ).toBeUndefined();
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(false);
  });

  it("stays on the screen and says so when the files cannot be deleted", async () => {
    seedDraft();
    failingUris.add(FOLDER);
    await renderHeader();
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));

    await fireEvent.press(screen.getByRole("button", { name: "Discard" }));

    expect(
      await screen.findByText(/could not be discarded/i),
    ).toBeOnTheScreen();
    expect(mockDismissTo).not.toHaveBeenCalled();
    expect(usePodDraftStore.getState().drafts[draftKeyOf(ORDER)]).toBeDefined();
  });

  it("treats Android back on the first step as the X", async () => {
    await renderHeader("photo");

    let handled: boolean | null | undefined;
    await act(async () => {
      handled = pressAndroidBack();
    });

    expect(handled).toBe(true);
    expect(screen.getByText("Discard this delivery?")).toBeOnTheScreen();
  });

  it("leaves Android back alone on the later steps", async () => {
    await renderHeader("signature");

    await act(async () => {
      pressAndroidBack();
    });

    expect(backListeners).toHaveLength(0);
    expect(screen.queryByText("Discard this delivery?")).toBeNull();
  });
});
