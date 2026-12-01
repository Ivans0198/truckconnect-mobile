import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { directories, files } from "@/test/file-system-double";
import {
  atDeliveryOrder,
  photoAndSignatureDraft,
  podPhotoFile,
  podSignatureFile,
} from "@/test/order-fixtures";
import { DRIVER_ID } from "@/test/queue-fixtures";
import { apiUrl, POD_UPLOAD_URL, server } from "@/test/server";

import { PodConfirmScreen } from "./confirm-screen";
import { draftKeyOf, usePodDraftStore } from "./draft-store";

const mockReplace = jest.fn();
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    dismissTo: (...args: unknown[]) => mockDismissTo(...args),
  },
}));

jest.mock("@/uploads/read-file", () => ({
  readFile: jest.fn(async (uri: string) => {
    const { files: disk } = jest.requireActual("@/test/file-system-double");
    const content = disk.get(uri);
    if (content === undefined)
      throw new Error(`The file ${uri} does not exist`);
    return { body: new Blob([content]), sizeBytes: content.length };
  }),
}));

const ORDER_ID = atDeliveryOrder.id;
const ORDER = { driverId: DRIVER_ID, orderId: ORDER_ID };
const FOLDER = `file:///documents/pod/${DRIVER_ID}/${ORDER_ID}/`;
const PHOTO = { ...podPhotoFile, uri: `${FOLDER}photo.jpg` };
const SIGNATURE = { ...podSignatureFile, uri: `${FOLDER}signature.png` };
const NOTES_MAX = 1000;
const ERROR_RETRYABLE = "Could not send. Check your connection and try again.";

let client: QueryClient;
let registerCalls: number;
let uploadUrlCalls: number;

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  registerCalls = 0;
  uploadUrlCalls = 0;
  files.set(PHOTO.uri, "photo-bytes");
  files.set(SIGNATURE.uri, "sig-bytes");
  directories.add(FOLDER);
  usePodDraftStore.setState({ drafts: {} });
  usePodDraftStore.setState({
    drafts: {
      [draftKeyOf(ORDER)]: {
        ...photoAndSignatureDraft,
        driverId: DRIVER_ID,
        photo: PHOTO,
        signature: SIGNATURE,
      },
    },
  });
  server.use(
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(atDeliveryOrder)),
    http.post(apiUrl("/orders/:id/pod/upload-url"), async ({ request }) => {
      uploadUrlCalls += 1;
      const { asset } = (await request.json()) as { asset: string };
      return HttpResponse.json(
        {
          uploadUrl: POD_UPLOAD_URL,
          fileKey: `pod/${asset}-key`,
          expiresInSeconds: 900,
        },
        { status: 201 },
      );
    }),
  );
});

const draftOf = () => usePodDraftStore.getState().drafts[draftKeyOf(ORDER)];

async function renderStep(): Promise<void> {
  await render(
    <QueryClientProvider client={client}>
      <PodConfirmScreen orderId={ORDER_ID} />
    </QueryClientProvider>,
  );
  await screen.findByText("Review & confirm");
}

const submit = () =>
  fireEvent.press(
    screen.getByRole("button", { name: "Submit & Mark Delivered" }),
  );

function registerReturning(status: number) {
  return http.post(apiUrl("/orders/:id/pod"), () => {
    registerCalls += 1;
    return HttpResponse.json({ message: "no" }, { status });
  });
}

describe("the step 3 summary", () => {
  it("marks the photo and the signature as done", async () => {
    await renderStep();

    expect(screen.getByLabelText(/^Photo, done/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Signature, done/)).toBeOnTheScreen();
    expect(screen.getByLabelText(/^Confirm, current step/)).toBeOnTheScreen();
  });

  it("shows the delivery card with the times, the receiver and the pallets", async () => {
    await renderStep();

    expect(
      screen.getByText(`Delivered to ${atDeliveryOrder.deliverySuburb}`),
    ).toBeOnTheScreen();
    expect(screen.getByText(atDeliveryOrder.deliveryAddress)).toBeOnTheScreen();
    expect(screen.getByText("Arrived")).toBeOnTheScreen();
    expect(screen.getByText("12:10 PM")).toBeOnTheScreen();
    expect(screen.getByText("Unloaded")).toBeOnTheScreen();
    expect(screen.getByText("12:30 PM · 20 min")).toBeOnTheScreen();
    expect(screen.getByText("Signed by")).toBeOnTheScreen();
    expect(screen.getAllByText("Pat Receiving")[0]).toBeOnTheScreen();
    expect(screen.getByText("Role")).toBeOnTheScreen();
    expect(screen.getByText("Dock manager")).toBeOnTheScreen();
    expect(screen.getByText("Pallets delivered")).toBeOnTheScreen();
    expect(
      screen.getByText(String(atDeliveryOrder.totalPallets)),
    ).toBeOnTheScreen();
  });

  it("leaves the Role row out when there is no role", async () => {
    usePodDraftStore.getState().setReceiver(ORDER, { name: "Pat", role: "" });

    await renderStep();

    expect(screen.queryByText("Role")).not.toBeOnTheScreen();
  });

  it("leaves the Arrived row out when the order has no arrival", async () => {
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json({ ...atDeliveryOrder, events: [] }),
      ),
    );

    await renderStep();

    expect(screen.queryByText("Arrived")).not.toBeOnTheScreen();
    expect(screen.getByText("12:30 PM")).toBeOnTheScreen();
  });

  it("shows the photo with its time and suburb, and the signature with its name and time", async () => {
    await renderStep();

    expect(screen.getByText("Proof of delivery")).toBeOnTheScreen();
    expect(
      screen.getByText(`12:30 PM · ${atDeliveryOrder.deliverySuburb} VIC`),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("The delivery photo").props.source).toEqual({
      uri: PHOTO.uri,
    });
    expect(
      screen.getByLabelText("The receiver's signature").props.source,
    ).toEqual({
      uri: SIGNATURE.uri,
    });
    expect(screen.getByText("12:32 PM")).toBeOnTheScreen();
    expect(screen.getAllByText("Pat Receiving")).toHaveLength(2);
  });

  it("opens the photo full size and closes it", async () => {
    await renderStep();

    await fireEvent.press(
      screen.getByRole("button", { name: "View the photo full size" }),
    );
    expect(
      screen.getByLabelText("The delivery photo, full size"),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Close photo" }));
    expect(
      screen.queryByLabelText("The delivery photo, full size"),
    ).not.toBeOnTheScreen();
  });

  it("shows the earnings in AUD without the payday sentence", async () => {
    await renderStep();

    expect(screen.getByText("Earnings for this order")).toBeOnTheScreen();
    expect(screen.getByText("$336.00")).toBeOnTheScreen();
    expect(screen.queryByText(/paid on/i)).not.toBeOnTheScreen();
  });

  it("caps the notes at 1000 characters and shows the counter", async () => {
    await renderStep();
    const field = screen.getByLabelText("Delivery notes");

    expect(field.props.maxLength).toBe(NOTES_MAX);
    expect(screen.getByText(`0/${NOTES_MAX}`)).toBeOnTheScreen();
    await fireEvent.changeText(field, "x".repeat(NOTES_MAX));
    expect(screen.getByText(`${NOTES_MAX}/${NOTES_MAX}`)).toBeOnTheScreen();
    expect(draftOf()?.notes).toHaveLength(NOTES_MAX);
  });

  it("goes back to step 2 from Edit signature keeping the draft", async () => {
    await renderStep();

    await fireEvent.press(
      screen.getByRole("button", { name: "← Edit signature" }),
    );

    expect(draftOf()?.step).toBe("signature");
    expect(draftOf()?.signature).toEqual(SIGNATURE);
    expect(draftOf()?.receiverName).toBe("Pat Receiving");
    expect(mockReplace).toHaveBeenCalledWith(
      `/orders/${ORDER_ID}/pod/signature`,
    );
  });

  it("returns to the step that is missing when the draft has no signature", async () => {
    usePodDraftStore.getState().setSignature(ORDER, null);

    await render(
      <QueryClientProvider client={client}>
        <PodConfirmScreen orderId={ORDER_ID} />
      </QueryClientProvider>,
    );

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith(
        `/orders/${ORDER_ID}/pod/signature`,
      ),
    );
  });
});

describe("submitting with a connection", () => {
  it("disables the button, announces Sending... and ignores a second tap", async () => {
    await renderStep();

    await submit();
    await submit();

    expect(await screen.findByText("Sending...")).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Submit & Mark Delivered" }),
    ).toBeDisabled();
    expect(screen.getByText("Sending...").props.accessibilityLiveRegion).toBe(
      "polite",
    );
    await screen.findByText("Delivery complete");
    expect(uploadUrlCalls).toBe(2);
  });

  it("registers the POD with the notes and shows Delivery complete", async () => {
    let body: Record<string, unknown> = {};
    server.use(
      http.post(apiUrl("/orders/:id/pod"), async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...atDeliveryOrder, status: "DELIVERED" });
      }),
    );
    await renderStep();
    await fireEvent.changeText(
      screen.getByLabelText("Delivery notes"),
      "Left at bay 4",
    );

    await submit();

    expect(await screen.findByText("Delivery complete")).toBeOnTheScreen();
    expect(body).toMatchObject({
      photoKey: "pod/photo-key",
      signatureKey: "pod/signature-key",
      signedByName: "Pat Receiving",
      signedByRole: "Dock manager",
      notes: "Left at bay 4",
    });
    expect(screen.getByText(atDeliveryOrder.orderNumber)).toBeOnTheScreen();
  });

  it("stores the delivered order, refreshes the orders and clears the draft and its files", async () => {
    const delivered = { ...atDeliveryOrder, status: "DELIVERED" };
    let isRegistered = false;
    server.use(
      http.get(apiUrl("/orders/:id"), () =>
        HttpResponse.json(isRegistered ? delivered : atDeliveryOrder),
      ),
      http.post(apiUrl("/orders/:id/pod"), () => {
        isRegistered = true;
        return HttpResponse.json(delivered);
      }),
    );
    const invalidate = jest.spyOn(client, "invalidateQueries");
    await renderStep();

    await submit();
    await screen.findByText("Delivery complete");

    await waitFor(() => expect(draftOf()).toBeUndefined());
    expect(files.has(PHOTO.uri)).toBe(false);
    expect(files.has(SIGNATURE.uri)).toBe(false);
    expect(
      client.getQueryData<{ status: string }>(["orders", ORDER_ID])?.status,
    ).toBe("DELIVERED");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["orders"] });
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("goes back to Home from the confirmation", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/pod"), () =>
        HttpResponse.json({ ...atDeliveryOrder, status: "DELIVERED" }),
      ),
    );
    await renderStep();
    await submit();

    await fireEvent.press(
      await screen.findByRole("button", { name: "Back to Home" }),
    );

    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });

  it.each([
    [400, /no longer at the delivery stop/],
    [403, /not assigned to you/],
    [404, /no longer available/],
  ])("explains a %i rejection and does not retry", async (status, message) => {
    server.use(registerReturning(status));
    await renderStep();

    await submit();

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(registerCalls).toBe(1);
    expect(draftOf()).toBeDefined();
    expect(files.has(PHOTO.uri)).toBe(true);
    expect(
      screen.getByRole("button", { name: "Submit & Mark Delivered" }),
    ).toBeDisabled();
  });

  it("does not send again after a rejection and offers the order and Home", async () => {
    server.use(registerReturning(403));
    await renderStep();
    await submit();
    await screen.findByText(/not assigned to you/);

    await submit();
    await submit();

    expect(registerCalls).toBe(1);
    expect(
      screen.queryByRole("button", { name: "← Edit signature" }),
    ).not.toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: "Back to order" }),
    );
    expect(mockDismissTo).toHaveBeenCalledWith(`/orders/${ORDER_ID}`);
    await fireEvent.press(screen.getByRole("button", { name: "Back to Home" }));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
  });

  it("keeps the draft and says so when the failure can be retried", async () => {
    server.use(registerReturning(503));
    await renderStep();

    await submit();

    expect(await screen.findByText(ERROR_RETRYABLE)).toBeOnTheScreen();
    expect(draftOf()).toBeDefined();
    expect(files.has(SIGNATURE.uri)).toBe(true);
    expect(
      screen.getByRole("button", { name: "Submit & Mark Delivered" }),
    ).toBeEnabled();
  });

  it("does not upload again the files that already went up when the driver retries", async () => {
    let attempt = 0;
    server.use(
      http.post(apiUrl("/orders/:id/pod"), () => {
        attempt += 1;
        return attempt === 1
          ? HttpResponse.json({ message: "later" }, { status: 503 })
          : HttpResponse.json({ ...atDeliveryOrder, status: "DELIVERED" });
      }),
    );
    await renderStep();
    await submit();
    await screen.findByText(ERROR_RETRYABLE);

    await submit();

    await screen.findByText("Delivery complete");
    expect(uploadUrlCalls).toBe(2);
  });

  it("keeps the draft and says so when there is no network", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/pod/upload-url"), () =>
        HttpResponse.error(),
      ),
    );
    await renderStep();

    await submit();

    expect(await screen.findByText(ERROR_RETRYABLE)).toBeOnTheScreen();
    expect(draftOf()).toBeDefined();
  });
});
