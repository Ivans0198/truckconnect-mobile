import {
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { failingUris, files } from "@/test/file-system-double";
import {
  fix,
  setLastKnownPosition,
  setLocationPermission,
} from "@/test/native-doubles";
import { atDeliveryOrder, podPhotoFile } from "@/test/order-fixtures";
import { DRIVER_ID } from "@/test/queue-fixtures";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { drag } from "@/test/touch";

import { draftKeyOf, usePodDraftStore } from "./draft-store";
import { PodSignatureScreen } from "./signature-screen";

const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    dismissTo: jest.fn(),
  },
}));

const mockExport = jest.fn();
jest.mock("./export-signature", () => ({
  exportSignature: (...args: unknown[]) => mockExport(...args),
}));

const ORDER_ID = atDeliveryOrder.id;
const ORDER = { driverId: DRIVER_ID, orderId: ORDER_ID };
const FOLDER = `file:///documents/pod/${DRIVER_ID}/${ORDER_ID}/`;
const SIGNATURE_URI = `${FOLDER}signature.png`;
const PHOTO = { ...podPhotoFile, capturedAt: "2026-11-26T23:46:00.000Z" };

beforeEach(() => {
  jest.clearAllMocks();
  mockExport.mockResolvedValue("PNG-BASE64");
  usePodDraftStore.setState({ drafts: {} });
  usePodDraftStore.getState().createDraft({ ...ORDER, photo: PHOTO });
  usePodDraftStore.getState().setStep(ORDER, "signature");
  server.use(
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(atDeliveryOrder)),
  );
});

const draftOf = () => usePodDraftStore.getState().drafts[draftKeyOf(ORDER)];

async function renderStep(): Promise<void> {
  await renderWithQuery(<PodSignatureScreen orderId={ORDER_ID} />);
  await screen.findByText("Customer signature");
}

async function sign(): Promise<void> {
  await drag(screen.getByLabelText("Signature pad"), [
    [10, 10],
    [60, 40],
    [100, 20],
  ]);
}

const complete = () =>
  fireEvent.press(screen.getByRole("button", { name: "Complete delivery" }));
const nameField = () => screen.getByLabelText("Receiver's name");
const roleField = () => screen.getByLabelText("Role or title (optional)");

describe("the step 2 screen", () => {
  it("shows the step indicator, the captured photo and where it was taken", async () => {
    await renderStep();

    expect(screen.getByLabelText(/^Photo, done/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Signature, current step/)).toBeOnTheScreen();
    expect(screen.getByText("Photo captured")).toBeOnTheScreen();
    expect(
      screen.getByText(`10:46 AM · ${atDeliveryOrder.deliverySuburb} VIC`),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("The captured photo").props.source).toEqual({
      uri: PHOTO.uri,
    });
    expect(screen.getByRole("button", { name: "Retake" })).toBeOnTheScreen();
  });

  it("shows the order, the pallets and the payout in the footer", async () => {
    await renderStep();

    const { orderNumber, totalPallets } = atDeliveryOrder;
    expect(
      screen.getByText(
        `Order ${orderNumber} · ${totalPallets} pallets · $336.00 to payout`,
      ),
    ).toBeOnTheScreen();
  });

  it("clears the signature", async () => {
    await renderStep();
    await sign();
    expect(screen.queryAllByTestId("signature-stroke")).toHaveLength(1);

    await fireEvent.press(screen.getByRole("button", { name: "Clear" }));

    expect(screen.queryAllByTestId("signature-stroke")).toHaveLength(0);
  });

  it("does not advance with an empty pad and asks for the signature", async () => {
    await renderStep();
    await fireEvent.changeText(nameField(), "Sarah Mitchell");

    await complete();

    expect(
      await screen.findByText("Ask the receiver to sign"),
    ).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockExport).not.toHaveBeenCalled();
  });

  it.each(["", " ", "A", "  B  "])(
    "does not advance with the name %j and shows an error on the field",
    async (name) => {
      await renderStep();
      await sign();
      await fireEvent.changeText(nameField(), name);

      await complete();

      expect(
        await screen.findByText("Enter the name of the person who signs"),
      ).toBeOnTheScreen();
      expect(mockReplace).not.toHaveBeenCalled();
    },
  );

  it("limits the name to 120 characters and the role to 100", async () => {
    await renderStep();

    expect(nameField().props.maxLength).toBe(120);
    expect(roleField().props.maxLength).toBe(100);
  });

  it("accepts a name of 120 characters and a role of 100", async () => {
    await renderStep();
    await sign();
    await fireEvent.changeText(nameField(), "n".repeat(120));
    await fireEvent.changeText(roleField(), "r".repeat(100));

    await complete();

    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
    expect(draftOf()).toMatchObject({
      receiverName: "n".repeat(120),
      receiverRole: "r".repeat(100),
    });
  });

  it("saves the signature as a PNG, keeps the receiver and opens step 3", async () => {
    await renderStep();
    await sign();
    await fireEvent.changeText(nameField(), "  Sarah Mitchell ");
    await fireEvent.changeText(roleField(), "Dock manager");

    await complete();

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/orders/${ORDER_ID}/pod/confirm`,
      ),
    );
    expect(files.get(SIGNATURE_URI)).toBe("base64:PNG-BASE64");
    expect(draftOf()).toMatchObject({
      step: "confirm",
      receiverName: "Sarah Mitchell",
      receiverRole: "Dock manager",
      signature: { uri: SIGNATURE_URI, mimeType: "image/png" },
    });
    expect(draftOf()?.signature?.capturedAt).toEqual(expect.any(String));
  });

  it("tells the driver when the signature cannot be saved and stays", async () => {
    failingUris.add(SIGNATURE_URI);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    await renderStep();
    await sign();
    await fireEvent.changeText(nameField(), "Sarah Mitchell");

    await complete();

    expect(
      await screen.findByText(/The signature could not be saved/),
    ).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(draftOf()?.step).toBe("signature");
  });

  it("keeps the signature, the name and the role when the driver retakes the photo", async () => {
    await renderStep();
    await sign();
    await fireEvent.changeText(nameField(), "Sarah Mitchell");
    await fireEvent.changeText(roleField(), "Dock manager");

    await fireEvent.press(screen.getByRole("button", { name: "Retake" }));

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(`/orders/${ORDER_ID}/pod/photo`),
    );
    expect(draftOf()).toMatchObject({
      step: "photo",
      receiverName: "Sarah Mitchell",
      receiverRole: "Dock manager",
      signature: { uri: SIGNATURE_URI },
    });
    expect(files.get(SIGNATURE_URI)).toBe("base64:PNG-BASE64");
  });

  it("comes back with the saved signature and lets the driver advance with it", async () => {
    files.set(SIGNATURE_URI, "PNG-BASE64");
    usePodDraftStore.getState().setSignature(ORDER, {
      uri: SIGNATURE_URI,
      mimeType: "image/png",
      capturedAt: "2026-11-27T00:50:00.000Z",
    });
    usePodDraftStore
      .getState()
      .setReceiver(ORDER, { name: "Sarah Mitchell", role: "Dock manager" });
    await renderStep();

    expect(nameField().props.value).toBe("Sarah Mitchell");
    expect(roleField().props.value).toBe("Dock manager");
    expect(screen.getByLabelText("Saved signature")).toBeOnTheScreen();

    await complete();

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/orders/${ORDER_ID}/pod/confirm`,
      ),
    );
    expect(mockExport).not.toHaveBeenCalled();
  });

  it("keeps the button outside the scroll so the keyboard never covers it", async () => {
    await renderStep();

    const scroll = screen.getByTestId("signature-scroll");
    expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
    expect(
      within(scroll).queryByRole("button", { name: "Complete delivery" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Complete delivery" }),
    ).toBeOnTheScreen();
  });
});

describe("the location row", () => {
  const { deliveryLat, deliveryLng, deliveryAddress } = atDeliveryOrder;

  it("is green and says how close the phone is", async () => {
    setLocationPermission("granted");
    setLastKnownPosition(fix(deliveryLat + 0.0004, deliveryLng)); // ~44 m
    await renderStep();

    expect(await screen.findByText("Location verified")).toBeOnTheScreen();
    expect(screen.getByText(deliveryAddress)).toBeOnTheScreen();
    expect(screen.getByText(/^Within \d+ m$/)).toBeOnTheScreen();
  });

  it("is amber when far away and does not block the delivery", async () => {
    setLocationPermission("granted");
    setLastKnownPosition(fix(deliveryLat + 0.02, deliveryLng)); // ~2.2 km
    await renderStep();

    expect(
      await screen.findByText(/^\d+\.\d km from the delivery address$/),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Location verified")).toBeNull();

    await sign();
    await fireEvent.changeText(nameField(), "Sarah Mitchell");
    await complete();
    await waitFor(() => expect(mockReplace).toHaveBeenCalled());
  });

  it("is hidden without a permission", async () => {
    setLocationPermission("denied");
    setLastKnownPosition(fix(deliveryLat, deliveryLng));
    await renderStep();

    expect(screen.queryByText("Location verified")).toBeNull();
    expect(screen.queryByText(/from the delivery address/)).toBeNull();
  });

  it("is hidden without a position", async () => {
    setLocationPermission("granted");
    setLastKnownPosition(null);
    await renderStep();

    expect(screen.queryByText("Location verified")).toBeNull();
    expect(screen.queryByText(/from the delivery address/)).toBeNull();
  });
});
