import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { http, HttpResponse } from "msw";

import { endSession } from "@/auth/end-session";
import { useQueueStore } from "@/offline/queue-store";
import { HomeScreen } from "@/orders/home-screen";
import type { Order } from "@/orders/types";
import { directories, files } from "@/test/file-system-double";
import { fatigueStatusFixture } from "@/test/fatigue-fixtures";
import {
  atDeliveryOrder,
  cancelledOrder,
  ordersPage,
  photoAndSignatureDraft,
  podPhotoFile,
  podSignatureFile,
} from "@/test/order-fixtures";
import { QueueDrainHost } from "@/test/queue-drain-host";
import { DRIVER_ID, queuedStatus } from "@/test/queue-fixtures";
import { apiUrl, POD_UPLOAD_URL, server } from "@/test/server";
import {
  isTrackingRunning,
  startTracking,
  stopTracking,
} from "@/tracking/tracking";
import { useTrackingSync } from "@/tracking/use-tracking-sync";

import { PodConfirmScreen } from "./confirm-screen";
import * as podLocationModule from "./pod-location";
import { enqueuePod } from "./enqueue-pod";
import {
  draftKeyOf,
  purgeExpiredDrafts,
  usePodDraftStore,
} from "./draft-store";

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
const QUEUED = "Saved. It will sync when you're back online";
const delivered = { ...atDeliveryOrder, status: "DELIVERED" as const };
const WEEK_MS = 7 * 86_400_000;

// El back: la orden que ve y lo que recibió.
let serverOrder: Order;
let registerStatus: number;
let calls: string[];

function Screens(): React.JSX.Element {
  useTrackingSync();
  return (
    <>
      <QueueDrainHost />
      <HomeScreen />
      <PodConfirmScreen orderId={ORDER_ID} />
    </>
  );
}

const pods = () =>
  useQueueStore
    .getState()
    .actions.flatMap((action) => (action.kind === "pod" ? [action] : []));
const draft = () => usePodDraftStore.getState().drafts[draftKeyOf(ORDER)];

function seedDraft(): void {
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
}

beforeEach(async () => {
  await stopTracking();
  onlineManager.setOnline(true);
  serverOrder = atDeliveryOrder;
  registerStatus = 200;
  calls = [];
  useQueueStore.setState({ actions: [], notices: [] });
  seedDraft();
  server.use(
    http.get(apiUrl("/fatigue/status"), () =>
      HttpResponse.json({ ...fatigueStatusFixture, state: "working" }),
    ),
    http.get(apiUrl("/orders"), ({ request }) => {
      const isInProgress =
        new URL(request.url).searchParams.get("status") === "in_progress";
      const isOver = serverOrder.status === "DELIVERED";
      return HttpResponse.json(
        ordersPage(isInProgress && isOver ? [] : [serverOrder]),
      );
    }),
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(serverOrder)),
    http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
      const { status } = (await request.json()) as { status: string };
      calls.push(`status:${status}`);
      serverOrder = { ...serverOrder, status: status as Order["status"] };
      return HttpResponse.json(serverOrder);
    }),
    http.post(apiUrl("/orders/:id/pod/upload-url"), async ({ request }) => {
      const { asset } = (await request.json()) as { asset: string };
      calls.push(`upload:${asset}`);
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
      calls.push("register");
      if (registerStatus !== 200) {
        return HttpResponse.json({ message: "x" }, { status: registerStatus });
      }
      serverOrder = delivered;
      return HttpResponse.json(delivered);
    }),
  );
});

afterEach(async () => {
  onlineManager.setOnline(true);
  await stopTracking();
});

async function renderScreens(): Promise<void> {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  await render(
    <QueryClientProvider client={client}>
      <Screens />
    </QueryClientProvider>,
  );
  await screen.findByText("Review & confirm");
}

const submit = async () =>
  fireEvent.press(
    await screen.findByRole("button", { name: "Submit & Mark Delivered" }),
  );

// La pantalla se abre con red (sus datos ya están en la caché) y se corta antes
// de enviar, como en un dock sin señal.
async function submitOffline(): Promise<void> {
  await renderScreens();
  await act(async () => onlineManager.setOnline(false));
  await submit();
  await screen.findByText(QUEUED);
}

async function goBackOnline(): Promise<void> {
  await act(async () => onlineManager.setOnline(true));
}

describe("delivering without a connection (US4)", () => {
  it("queues the POD with its files and says it will sync", async () => {
    await submitOffline();

    expect(pods()).toHaveLength(1);
    expect(pods()[0]).toMatchObject({
      orderId: ORDER_ID,
      files: { photo: PHOTO, signature: SIGNATURE },
      receiver: { name: "Pat Receiving", role: "Dock manager" },
    });
    expect(calls).toEqual([]);
    expect(draft()).toBeUndefined();
    expect(files.has(PHOTO.uri)).toBe(true);
    expect(files.has(SIGNATURE.uri)).toBe(true);
  });

  it("keeps the time of the Submit tap, not the time it was queued (#215)", async () => {
    const tappedAt = "2026-11-27T02:00:00.000Z";
    jest
      .spyOn(podLocationModule, "podLocation")
      .mockImplementationOnce(async () => {
        // El GPS tarda: la hora tiene que ser la de antes de esperarlo.
        jest.setSystemTime(Date.parse("2026-11-27T02:05:00.000Z"));
        return null;
      });
    await renderScreens();
    await act(async () => onlineManager.setOnline(false));
    jest.useFakeTimers({
      now: Date.parse(tappedAt),
      doNotFake: [
        "hrtime",
        "nextTick",
        "performance",
        "queueMicrotask",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "requestIdleCallback",
        "cancelIdleCallback",
        "setImmediate",
        "clearImmediate",
        "setInterval",
        "clearInterval",
        "setTimeout",
        "clearTimeout",
      ],
    });
    try {
      await submit();
      await screen.findByText(QUEUED);
    } finally {
      jest.useRealTimers();
    }

    expect(pods()[0]?.occurredAt).toBe(tappedAt);
  });

  it("shows the order as Delivered with Pending sync on Home", async () => {
    await submitOffline();

    const card = await screen.findByTestId(`order-card-${ORDER_ID}`);
    await waitFor(() =>
      expect(within(card).getByText("Delivered")).toBeOnTheScreen(),
    );
    expect(within(card).getByText("Pending sync")).toBeOnTheScreen();
  });

  it("stops the GPS tracking of the order", async () => {
    await startTracking({
      id: ORDER_ID,
      orderNumber: atDeliveryOrder.orderNumber,
    });

    await submitOffline();

    await waitFor(async () => expect(await isTrackingRunning()).toBe(false));
  });

  it("keeps the time when the register does not get out with a connection (#215)", async () => {
    server.use(
      http.post(apiUrl("/orders/:id/pod"), () => HttpResponse.error()),
    );
    await renderScreens();

    await submit();

    await screen.findByText(QUEUED);
    expect(pods()[0]?.occurredAt).toEqual(expect.any(String));
  });

  it("keeps no time when the register answered 503 and the network dropped before the queue's first attempt (#215)", async () => {
    let registers = 0;
    server.use(
      http.post(apiUrl("/orders/:id/pod"), () => {
        registers += 1;
        return registers === 1
          ? HttpResponse.json({ message: "later" }, { status: 503 })
          : HttpResponse.error();
      }),
    );
    await renderScreens();

    await submit();

    await screen.findByText(QUEUED);
    await waitFor(() => expect(pods()[0]?.attempts).toBe(1));
    expect(pods()[0]?.networkFailed).toBe(true);
    expect(pods()[0]).not.toHaveProperty("occurredAt");
  });

  it.each([500, 429, 401])(
    "queues the POD when the register answers %i with a connection",
    async (status) => {
      registerStatus = status;
      await renderScreens();

      await submit();

      expect(await screen.findByText(QUEUED)).toBeOnTheScreen();
      expect(pods()).toHaveLength(1);
      expect(pods()[0]).not.toHaveProperty("occurredAt");
    },
  );

  it("queues the POD straight away when a change of the order is waiting in the queue", async () => {
    // El cambio no sale (el back falla): sigue en la cola, y el POD va detrás
    // de él sin intentar la subida.
    server.use(
      http.post(apiUrl("/orders/:id/status"), () =>
        HttpResponse.json({ message: "later" }, { status: 503 }),
      ),
    );
    useQueueStore.setState({
      actions: [
        queuedStatus({
          driverId: DRIVER_ID,
          orderId: ORDER_ID,
          status: "AT_DELIVERY",
        }),
      ],
    });
    await renderScreens();

    await submit();

    await screen.findByText(QUEUED);
    expect(pods()).toHaveLength(1);
    expect(pods()[0]).not.toHaveProperty("occurredAt");
    expect(calls.filter((call) => call.startsWith("upload"))).toEqual([]);
  });

  it("sends the AT_DELIVERY change first and the POD after it, then clears the mark and the files", async () => {
    serverOrder = { ...atDeliveryOrder, status: "IN_TRANSIT" };
    useQueueStore.setState({
      actions: [
        queuedStatus({
          driverId: DRIVER_ID,
          orderId: ORDER_ID,
          status: "AT_DELIVERY",
          createdAt: "2026-11-27T01:00:00.000Z",
        }),
      ],
    });
    await submitOffline();

    await goBackOnline();

    await waitFor(() => expect(pods()).toHaveLength(0));
    expect(calls).toEqual([
      "status:AT_DELIVERY",
      "upload:photo",
      "upload:signature",
      "register",
    ]);
    expect(files.has(PHOTO.uri)).toBe(false);
    expect(files.has(SIGNATURE.uri)).toBe(false);
    const card = await screen.findByTestId(`order-card-${ORDER_ID}`);
    await waitFor(() =>
      expect(within(card).queryByText("Pending sync")).toBeNull(),
    );
    expect(within(card).getByText("Delivered")).toBeOnTheScreen();
  });

  it("does not upload the photo again when it went up and the register failed", async () => {
    registerStatus = 503;
    await renderScreens();
    await submit();
    await screen.findByText(QUEUED);
    expect(pods()[0]?.keys.photo).toBe("pod/photo-key");
    calls = [];
    registerStatus = 200;

    await act(async () => {
      useQueueStore.setState({
        actions: [...useQueueStore.getState().actions],
      });
      useQueueStore
        .getState()
        .add({ ...queuedStatus({ driverId: DRIVER_ID, orderId: "other" }) });
    });

    await waitFor(() => expect(pods()).toHaveLength(0));
    expect(calls.filter((call) => call.startsWith("upload"))).toEqual([]);
    expect(calls).toContain("register");
  });

  it("keeps the queue, the drafts and the files when the app is mounted again", async () => {
    await submitOffline();
    const [queued] = pods();

    useQueueStore.setState({ actions: [] });
    await useQueueStore.persist.rehydrate();

    expect(pods()).toEqual([queued]);
    expect(files.has(PHOTO.uri)).toBe(true);
  });

  it("keeps the POD and its files in the queue when the driver logs out (the drain of the same account is covered by use-queue-drain)", async () => {
    await submitOffline();

    await act(() => endSession(null));

    expect(pods()).toHaveLength(1);
    expect(files.has(PHOTO.uri)).toBe(true);
  });

  it("does not add a second POD of the order (FR-029)", async () => {
    await submitOffline();
    seedDraft();

    const [first] = pods();
    const { kind: _kind, ...input } = first!;
    enqueuePod(input, DRIVER_ID);

    expect(pods()).toHaveLength(1);
  });
});

describe("a queued POD the back does not accept", () => {
  async function rejectQueuedPod(order: Order): Promise<void> {
    await submitOffline();
    registerStatus = 400;
    serverOrder = order;
    await goBackOnline();
    await waitFor(() => expect(pods()).toHaveLength(0));
  }

  it("goes back to being the draft at step 3 when the order is still at delivery", async () => {
    await rejectQueuedPod(atDeliveryOrder);

    await waitFor(() => expect(draft()).toBeDefined());
    expect(draft()).toMatchObject({
      step: "confirm",
      photo: PHOTO,
      signature: SIGNATURE,
      receiverName: "Pat Receiving",
      receiverRole: "Dock manager",
      expiresAt: null,
    });
    expect(useQueueStore.getState().notices).toEqual([
      expect.objectContaining({
        orderId: ORDER_ID,
        message: `Order ${atDeliveryOrder.orderNumber}: your proof of delivery was not accepted. Open the order to send it again.`,
      }),
    ]);
    expect(files.has(PHOTO.uri)).toBe(true);
  });

  it("is kept for 7 days when the order was cancelled, closing the notice deletes nothing, and then it is deleted", async () => {
    const cancelled = { ...cancelledOrder, id: ORDER_ID };
    await rejectQueuedPod(cancelled);

    await waitFor(() => expect(draft()).toBeDefined());
    const expiresAt = Date.parse(draft()!.expiresAt!);
    expect(expiresAt - Date.now()).toBeGreaterThan(WEEK_MS - 60_000);
    expect(useQueueStore.getState().notices[0]?.message).toContain(
      "kept on this phone for 7 days",
    );

    useQueueStore.getState().dismissNotice(ORDER_ID);
    expect(draft()).toBeDefined();
    expect(files.has(PHOTO.uri)).toBe(true);

    await act(() => purgeExpiredDrafts(expiresAt));

    expect(draft()).toBeUndefined();
    expect(files.has(PHOTO.uri)).toBe(false);
    expect(directories.has(FOLDER)).toBe(false);
  });

  it("is dragged back to a draft when an earlier change of the same order is rejected", async () => {
    serverOrder = { ...cancelledOrder, id: ORDER_ID };
    server.use(
      http.post(apiUrl("/orders/:id/status"), () =>
        HttpResponse.json({ message: "cancelled" }, { status: 400 }),
      ),
    );
    await renderScreens();
    await act(async () => onlineManager.setOnline(false));
    useQueueStore.getState().add(
      queuedStatus({
        driverId: DRIVER_ID,
        orderId: ORDER_ID,
        status: "AT_DELIVERY",
        createdAt: "2026-11-27T01:00:00.000Z",
      }),
    );
    await submit();
    await screen.findByText(QUEUED);

    await goBackOnline();

    await waitFor(() => expect(draft()).toBeDefined());
    expect(pods()).toHaveLength(0);
    expect(draft()?.expiresAt).not.toBeNull();
    expect(calls).toEqual([]);
  });
});

describe("a rejection with a connection (US3, scenario 8)", () => {
  it("leaves the draft with an expiry when the order is no longer at delivery", async () => {
    serverOrder = { ...cancelledOrder, id: ORDER_ID };
    registerStatus = 400;
    await renderScreens();

    await submit();

    await waitFor(() => expect(draft()?.expiresAt).not.toBeNull());
    expect(pods()).toHaveLength(0);
  });

  it("leaves the draft without an expiry when the order is still at delivery", async () => {
    registerStatus = 400;
    await renderScreens();

    await submit();

    await screen.findByText(/was not registered/);
    expect(draft()?.expiresAt).toBeNull();
  });
});
