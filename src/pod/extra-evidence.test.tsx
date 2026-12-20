import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { useQueueStore } from "@/offline/queue-store";
import { evidence } from "@/test/evidence-fixtures";
import { directories, files } from "@/test/file-system-double";
import {
  atDeliveryOrder,
  photoAndSignatureDraft,
  podPhotoFile,
  podSignatureFile,
} from "@/test/order-fixtures";
import { DRIVER_ID, queuedEvidence } from "@/test/queue-fixtures";
import { apiUrl, server } from "@/test/server";
import { pickFromGallery } from "@/uploads/pick-file";

import { PodConfirmScreen } from "./confirm-screen";
import { draftKeyOf, usePodDraftStore } from "./draft-store";

jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), dismissTo: jest.fn() },
}));
jest.mock("@/uploads/pick-file", () => ({
  takePhoto: jest.fn(),
  chooseFile: jest.fn(),
  pickFromGallery: jest.fn(),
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
const CACHE_PHOTO = "file:///cache/extra.jpg";

let client: QueryClient;
let stages: string[];
let delivered: number;

beforeEach(() => {
  jest.clearAllMocks();
  stages = [];
  delivered = 0;
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  directories.add(FOLDER);
  files.set(PHOTO.uri, "photo-bytes");
  files.set(SIGNATURE.uri, "sig-bytes");
  files.set(CACHE_PHOTO, "extra-bytes");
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
  jest.mocked(pickFromGallery).mockResolvedValue({
    kind: "picked",
    file: {
      uri: CACHE_PHOTO,
      name: "extra.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 11,
    },
  });
  server.use(
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(atDeliveryOrder)),
    http.get(apiUrl("/orders/:id/evidence"), () => HttpResponse.json([])),
    http.post(apiUrl("/orders/:id/evidence"), async ({ request }) => {
      const body = (await request.json()) as { stage: string };
      stages.push(body.stage);
      return HttpResponse.json(evidence({ stage: "DELIVERY" }), {
        status: 201,
      });
    }),
    http.post(apiUrl("/orders/:id/pod"), () => {
      delivered += 1;
      return HttpResponse.json({ ...atDeliveryOrder, status: "DELIVERED" });
    }),
  );
});

afterEach(() => onlineManager.setOnline(true));

async function renderConfirm(): Promise<void> {
  await render(
    <QueryClientProvider client={client}>
      <PodConfirmScreen orderId={ORDER_ID} />
    </QueryClientProvider>,
  );
  await screen.findByText("Review & confirm");
}

const button = (name: string) => screen.findByRole("button", { name });

async function addExtraPhoto(): Promise<void> {
  await fireEvent.press(await button("Add more"));
  await fireEvent.press(await button("Choose from gallery"));
}

describe("POD extra files", () => {
  it("offers Add more, and camera, gallery and document behind it", async () => {
    await renderConfirm();
    expect(
      screen.queryByRole("button", { name: "Choose from gallery" }),
    ).toBeNull();

    await fireEvent.press(await button("Add more"));

    expect(await button("Take photo")).toBeOnTheScreen();
    expect(await button("Choose from gallery")).toBeOnTheScreen();
    expect(await button("Attach document")).toBeOnTheScreen();
  });

  it("queues an extra file as delivery evidence", async () => {
    await renderConfirm();

    await addExtraPhoto();

    expect(await button("Remove photo 1")).toBeOnTheScreen();
    expect(useQueueStore.getState().actions).toMatchObject([
      { kind: "evidence", stage: "DELIVERY", orderId: ORDER_ID },
    ]);
  });

  it("puts the delivery behind a file that is still waiting", async () => {
    await renderConfirm();
    await act(() =>
      useQueueStore.setState({
        actions: [queuedEvidence({ orderId: ORDER_ID, stage: "DELIVERY" })],
      }),
    );

    await fireEvent.press(await button("Submit & Mark Delivered"));

    expect(
      await screen.findByText("Saved. It will be sent shortly"),
    ).toBeOnTheScreen();
    expect(useQueueStore.getState().actions.map((a) => a.kind)).toEqual([
      "evidence",
      "pod",
    ]);
    expect(delivered).toBe(0);
  });

  it("delivers without any extra file", async () => {
    await renderConfirm();

    await fireEvent.press(await button("Submit & Mark Delivered"));

    await waitFor(() => expect(delivered).toBe(1));
  });

  it("tells the driver when an extra file is not accepted", async () => {
    await renderConfirm();
    await act(() =>
      useQueueStore.getState().addNotice({
        subject: "order",
        orderId: ORDER_ID,
        orderNumber: atDeliveryOrder.orderNumber,
        filesDriverId: DRIVER_ID,
        message: "A delivery photo was not sent.",
      }),
    );

    expect(
      await screen.findByText("A delivery photo was not sent."),
    ).toBeOnTheScreen();
    await fireEvent.press(await button("Dismiss"));
    expect(useQueueStore.getState().notices).toEqual([]);
  });
});
