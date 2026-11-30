import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { directories, files } from "@/test/file-system-double";
import { setCameraPictureUri } from "@/test/native-doubles";
import { atDeliveryOrder } from "@/test/order-fixtures";
import { DRIVER_ID } from "@/test/queue-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { PodPhotoScreen } from "./photo-screen";
import { PodEntry } from "./pod-entry";

const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    dismissTo: (...args: unknown[]) => mockDismissTo(...args),
    back: jest.fn(),
    canGoBack: () => true,
  },
}));

const ORDER_ID = atDeliveryOrder.id;
const PICTURE = "file:///cache/Camera/picture.jpg";
const FOLDER = `file:///documents/pod/${DRIVER_ID}/${ORDER_ID}/`;
const statusWrites = jest.fn();

beforeEach(() => {
  mockReplace.mockClear();
  mockDismissTo.mockClear();
  statusWrites.mockClear();
  setCameraPictureUri(PICTURE);
  files.set(PICTURE, "jpeg-bytes");
  server.use(
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(atDeliveryOrder)),
    http.patch(apiUrl("/orders/:id/status"), () => {
      statusWrites();
      return HttpResponse.json(atDeliveryOrder);
    }),
  );
});

const draftOf = () =>
  usePodDraftStore.getState().drafts[
    draftKeyOf({ driverId: DRIVER_ID, orderId: ORDER_ID })
  ];

async function takeAndKeepPhoto() {
  const view = await renderWithQuery(<PodPhotoScreen orderId={ORDER_ID} />);
  await fireEvent.press(await screen.findByLabelText("Take photo"));
  await fireEvent.press(
    await screen.findByRole("button", { name: "Use photo" }),
  );
  await waitFor(() => expect(draftOf()?.step).toBe("signature"));
  return view;
}

describe("discarding from the photo step", () => {
  it("deletes the photo and the draft and returns to the order, still at delivery", async () => {
    await takeAndKeepPhoto();
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(true);

    await fireEvent.press(screen.getByLabelText("Close"));
    expect(await screen.findByText("Discard this delivery?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Discard" }));

    await waitFor(() =>
      expect(mockDismissTo).toHaveBeenCalledWith(`/active/${ORDER_ID}`),
    );
    expect(draftOf()).toBeUndefined();
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(false);
    expect(directories.has(FOLDER)).toBe(false);
    expect(statusWrites).not.toHaveBeenCalled();
  });

  it("stays where it was when the driver keeps editing", async () => {
    await takeAndKeepPhoto();

    await fireEvent.press(screen.getByLabelText("Close"));
    await fireEvent.press(
      await screen.findByRole("button", { name: "Keep editing" }),
    );

    expect(mockDismissTo).not.toHaveBeenCalled();
    expect(draftOf()?.photo).not.toBeNull();
    expect(files.has(`${FOLDER}photo.jpg`)).toBe(true);
  });
});

describe("resuming after the app closes", () => {
  it("opens step 2 with the saved photo when Complete delivery is tapped again", async () => {
    const first = await takeAndKeepPhoto();
    const saved = draftOf();
    first.unmount();
    mockReplace.mockClear();

    // Una app nueva lee el borrador del archivo: aquí, el estado persistido.
    await renderWithQuery(<PodEntry orderId={ORDER_ID} />);

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/orders/${ORDER_ID}/pod/signature`,
      ),
    );
    expect(draftOf()).toEqual(saved);
    expect(files.get(`${FOLDER}photo.jpg`)).toBe("jpeg-bytes");
  });
});
