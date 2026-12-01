import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { Linking } from "react-native";

import { files, failingUris } from "@/test/file-system-double";
import {
  setCameraPermission,
  setCameraPictureUri,
} from "@/test/native-doubles";
import { atDeliveryOrder } from "@/test/order-fixtures";
import { DRIVER_ID } from "@/test/queue-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";

import { POD_MAX_FILE_BYTES } from "./constants";
import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { PodPhotoScreen } from "./photo-screen";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    dismissTo: jest.fn(),
  },
}));

const ORDER_ID = atDeliveryOrder.id;
const PICTURE = "file:///cache/Camera/picture.jpg";
const FOLDER = `file:///documents/pod/${DRIVER_ID}/${ORDER_ID}/`;

beforeEach(() => {
  mockReplace.mockClear();
  setCameraPictureUri(PICTURE);
  files.set(PICTURE, "jpeg-bytes");
  server.use(
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(atDeliveryOrder)),
  );
});

async function renderPhotoStep(): Promise<void> {
  await renderWithQuery(<PodPhotoScreen orderId={ORDER_ID} />);
  await screen.findByText("Complete Delivery");
}

async function takePicture(): Promise<void> {
  await fireEvent.press(await screen.findByLabelText("Take photo"));
  await screen.findByText("Retake");
}

describe("PodPhotoScreen", () => {
  it("shows the header, the framing, the hints and the shutter", async () => {
    await renderPhotoStep();

    expect(screen.getByText("Complete Delivery")).toBeOnTheScreen();
    expect(screen.getByText(atDeliveryOrder.orderNumber)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Photo, current step/)).toBeOnTheScreen();
    expect(screen.getByTestId("camera-view").props.facing).toBe("back");
    expect(screen.getByTestId("camera-frame")).toBeOnTheScreen();
    expect(screen.getByText("Capture the unloaded cargo")).toBeOnTheScreen();
    expect(
      screen.getByText("Frame all pallets in the photo"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Photo will be timestamped and geotagged automatically"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Tap to capture · Hold steady for best quality"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Take photo")).toBeOnTheScreen();
  });

  it("has no gallery button or any way to attach a saved photo", async () => {
    await renderPhotoStep();

    expect(
      screen.queryByLabelText(/gallery|library|choose|attach/i),
    ).toBeNull();
    expect(screen.queryByText(/gallery|library|choose a photo/i)).toBeNull();
  });

  describe("camera permission", () => {
    it("explains the camera first and asks the system only after Continue", async () => {
      setCameraPermission("undetermined");
      await renderPhotoStep();

      expect(
        screen.getByText(
          /TruckConnect needs the camera to photograph the delivered cargo/,
        ),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("camera-view")).toBeNull();

      setCameraPermission("granted");
      await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

      expect(await screen.findByTestId("camera-view")).toBeOnTheScreen();
    });

    it("says the delivery cannot be completed without the camera and offers Open settings", async () => {
      setCameraPermission("denied");
      const openSettings = jest
        .spyOn(Linking, "openSettings")
        .mockResolvedValue(undefined);
      await renderPhotoStep();

      expect(
        screen.getByText(/without the camera you can't complete the delivery/i),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("camera-view")).toBeNull();

      await fireEvent.press(
        screen.getByRole("button", { name: "Open settings" }),
      );
      expect(openSettings).toHaveBeenCalled();
    });
  });

  describe("flash", () => {
    it("switches between off and on and says so in its name", async () => {
      await renderPhotoStep();
      expect(screen.getByTestId("camera-view").props.flash).toBe("off");

      await fireEvent.press(screen.getByLabelText("Flash off"));
      expect(screen.getByTestId("camera-view").props.flash).toBe("on");

      await fireEvent.press(screen.getByLabelText("Flash on"));
      expect(screen.getByTestId("camera-view").props.flash).toBe("off");
      expect(screen.getByLabelText("Flash off")).toBeOnTheScreen();
    });
  });

  describe("preview", () => {
    it("shows the photo with Retake and Use photo", async () => {
      await renderPhotoStep();
      await takePicture();

      expect(screen.getByTestId("photo-preview")).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Retake" })).toBeOnTheScreen();
      expect(
        screen.getByRole("button", { name: "Use photo" }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId("camera-view")).toBeNull();
    });

    it("goes back to the camera on Retake without keeping anything", async () => {
      await renderPhotoStep();
      await takePicture();

      await fireEvent.press(screen.getByRole("button", { name: "Retake" }));

      expect(await screen.findByTestId("camera-view")).toBeOnTheScreen();
      expect(screen.queryByText("Use photo")).toBeNull();
      expect(
        usePodDraftStore.getState().drafts[
          draftKeyOf({ driverId: DRIVER_ID, orderId: ORDER_ID })
        ],
      ).toBeUndefined();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it("keeps the photo, starts the draft at the signature and opens step 2", async () => {
      await renderPhotoStep();
      await takePicture();

      await fireEvent.press(screen.getByRole("button", { name: "Use photo" }));

      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith(
          `/orders/${ORDER_ID}/pod/signature`,
        ),
      );
      expect(files.get(`${FOLDER}photo.jpg`)).toBe("jpeg-bytes");
      const draft =
        usePodDraftStore.getState().drafts[
          draftKeyOf({ driverId: DRIVER_ID, orderId: ORDER_ID })
        ];
      expect(draft?.step).toBe("signature");
      expect(draft?.photo).toMatchObject({
        uri: `${FOLDER}photo.jpg`,
        mimeType: "image/jpeg",
      });
      expect(Number.isNaN(Date.parse(draft?.photo?.capturedAt ?? ""))).toBe(
        false,
      );
    });

    it("refuses a photo over the size limit and offers only Retake", async () => {
      files.set(PICTURE, "x".repeat(POD_MAX_FILE_BYTES + 1));
      await renderPhotoStep();
      await fireEvent.press(await screen.findByLabelText("Take photo"));

      expect(
        await screen.findByText("This photo is too large. Retake it."),
      ).toBeOnTheScreen();
      expect(screen.getByRole("button", { name: "Retake" })).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "Use photo" })).toBeNull();
    });

    it("accepts a photo of exactly the size limit", async () => {
      files.set(PICTURE, "x".repeat(POD_MAX_FILE_BYTES));
      await renderPhotoStep();
      await takePicture();

      expect(
        screen.getByRole("button", { name: "Use photo" }),
      ).toBeOnTheScreen();
    });

    it("says so, stays put and lets the driver retry when the photo cannot be saved", async () => {
      failingUris.add(`${FOLDER}photo.jpg`);
      await renderPhotoStep();
      await takePicture();

      await fireEvent.press(screen.getByRole("button", { name: "Use photo" }));

      expect(
        await screen.findByText(/photo could not be saved.*free space/i),
      ).toBeOnTheScreen();
      expect(mockReplace).not.toHaveBeenCalled();
      expect(
        usePodDraftStore.getState().drafts[
          draftKeyOf({ driverId: DRIVER_ID, orderId: ORDER_ID })
        ],
      ).toBeUndefined();

      failingUris.clear();
      await fireEvent.press(screen.getByRole("button", { name: "Use photo" }));
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith(
          `/orders/${ORDER_ID}/pod/signature`,
        ),
      );
    });
  });
});

describe("PodPhotoScreen after Retake", () => {
  it("replaces only the photo of the draft and keeps the signature and the receiver", async () => {
    const store = usePodDraftStore.getState();
    const order = { driverId: DRIVER_ID, orderId: ORDER_ID };
    const signature = {
      uri: `${FOLDER}signature.png`,
      mimeType: "image/png" as const,
      capturedAt: "2026-11-27T00:50:00.000Z",
    };
    store.createDraft({
      ...order,
      photo: {
        ...signature,
        uri: `${FOLDER}photo.jpg`,
        mimeType: "image/jpeg",
      },
    });
    store.setSignature(order, signature);
    store.setReceiver(order, { name: "Sarah Mitchell", role: "Dock manager" });
    store.setStep(order, "photo");
    await renderPhotoStep();

    await takePicture();
    await fireEvent.press(screen.getByRole("button", { name: "Use photo" }));

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(usePodDraftStore.getState().drafts[draftKeyOf(order)]).toMatchObject(
      {
        step: "signature",
        signature,
        receiverName: "Sarah Mitchell",
        receiverRole: "Dock manager",
      },
    );
  });
});
