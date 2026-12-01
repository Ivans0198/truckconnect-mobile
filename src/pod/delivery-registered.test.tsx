import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { HomeScreen } from "@/orders/home-screen";
import {
  isTrackingRunning,
  startTracking,
  stopTracking,
} from "@/tracking/tracking";
import { useTrackingSync } from "@/tracking/use-tracking-sync";
import { directories, files } from "@/test/file-system-double";
import { fatigueStatusFixture } from "@/test/fatigue-fixtures";
import {
  atDeliveryOrder,
  ordersPage,
  photoAndSignatureDraft,
  podPhotoFile,
  podSignatureFile,
} from "@/test/order-fixtures";
import { DRIVER_ID } from "@/test/queue-fixtures";
import { apiUrl, POD_UPLOAD_URL, server } from "@/test/server";

import { PodConfirmScreen } from "./confirm-screen";
import { draftKeyOf, usePodDraftStore } from "./draft-store";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    router: { replace: jest.fn(), dismissTo: jest.fn(), push: jest.fn() },
    useIsFocused: () => true,
    useFocusEffect: (callback: () => void) => {
      useEffect(() => {
        callback();
      }, [callback]);
    },
  };
});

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
const delivered = { ...atDeliveryOrder, status: "DELIVERED" as const };

// El back: la orden está AT_DELIVERY hasta que se registra el POD.
let isRegistered: boolean;

function Screens(): React.JSX.Element {
  useTrackingSync();
  return (
    <>
      <HomeScreen />
      <PodConfirmScreen orderId={ORDER_ID} />
    </>
  );
}

beforeEach(async () => {
  await stopTracking();
  isRegistered = false;
  files.set(PHOTO.uri, "photo-bytes");
  files.set(SIGNATURE.uri, "sig-bytes");
  directories.add(FOLDER);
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
    http.get(apiUrl("/fatigue/status"), () =>
      HttpResponse.json({ ...fatigueStatusFixture, state: "working" }),
    ),
    http.get(apiUrl("/orders"), ({ request }) => {
      const order = isRegistered ? delivered : atDeliveryOrder;
      const isInProgress =
        new URL(request.url).searchParams.get("status") === "in_progress";
      return HttpResponse.json(
        ordersPage(isInProgress && isRegistered ? [] : [order]),
      );
    }),
    http.get(apiUrl("/orders/:id"), () =>
      HttpResponse.json(isRegistered ? delivered : atDeliveryOrder),
    ),
    http.post(apiUrl("/orders/:id/pod/upload-url"), async ({ request }) => {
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
    http.post(apiUrl("/orders/:id/pod"), () => {
      isRegistered = true;
      return HttpResponse.json(delivered);
    }),
  );
});

afterEach(() => stopTracking());

describe("once the POD is registered (FR-023)", () => {
  async function deliver(): Promise<QueryClient> {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    await render(
      <QueryClientProvider client={client}>
        <Screens />
      </QueryClientProvider>,
    );
    await fireEvent.press(
      await screen.findByRole("button", { name: "Submit & Mark Delivered" }),
    );
    await screen.findByText("Delivery complete");
    return client;
  }

  it("leaves the order as Delivered on Home", async () => {
    await deliver();

    const card = await screen.findByTestId(`order-card-${ORDER_ID}`);
    await waitFor(() =>
      expect(within(card).getByText("Delivered")).toBeOnTheScreen(),
    );
  });

  it("stops the GPS tracking of the order", async () => {
    await startTracking({
      id: ORDER_ID,
      orderNumber: atDeliveryOrder.orderNumber,
    });
    expect(await isTrackingRunning()).toBe(true);

    await deliver();

    await waitFor(async () => expect(await isTrackingRunning()).toBe(false));
  });
});
