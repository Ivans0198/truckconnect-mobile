import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { http, HttpResponse } from "msw";
import { Linking } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { useQueueStore } from "@/offline/queue-store";
import { ActiveOrderScreen } from "@/orders/active-order-screen";
import type { Order } from "@/orders/types";
import { driverAccountFixture } from "@/test/auth-fixtures";
import { evidence } from "@/test/evidence-fixtures";
import { files } from "@/test/file-system-double";
import {
  atPickupOrder,
  enRoutePickupOrder,
  loadingOrder,
} from "@/test/order-fixtures";
import { QueueDrainHost } from "@/test/queue-drain-host";
import { renderWithQuery } from "@/test/render";
import { apiUrl, server } from "@/test/server";
import { swipeNextStep } from "@/test/swipe-next-step";
import { chooseFile, pickFromGallery, takePhoto } from "@/uploads/pick-file";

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
jest.mock("expo-router", () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  useIsFocused: () => true,
}));

const BLOCKED = "Add a photo or document of the load to continue";
const CACHE_PHOTO = "file:///cache/shot.jpg";
const PHOTO = {
  uri: CACHE_PHOTO,
  name: "shot.jpg",
  mimeType: "image/jpeg",
  sizeBytes: 11,
};

let sent: string[];

// Un back que recuerda la evidencia y los pasos que recibe.
function serveWorld(
  order: Order,
  initial = [] as ReturnType<typeof evidence>[],
) {
  let current = order;
  let stored = initial;
  server.use(
    http.get(apiUrl("/orders/:id"), () => HttpResponse.json(current)),
    http.get(apiUrl("/orders/:id/evidence"), () => HttpResponse.json(stored)),
    http.post(apiUrl("/orders/:id/evidence"), () => {
      sent.push("evidence");
      const row = evidence({ id: `ev-${stored.length + 1}` });
      stored = [...stored, row];
      return HttpResponse.json(row, { status: 201 });
    }),
    http.delete(apiUrl("/orders/:id/evidence/:evidenceId"), ({ params }) => {
      sent.push(`delete ${String(params.evidenceId)}`);
      stored = stored.filter((row) => row.id !== params.evidenceId);
      return new HttpResponse(null, { status: 204 });
    }),
    http.post(apiUrl("/orders/:id/status"), async ({ request }) => {
      const body = (await request.json()) as { status: Order["status"] };
      sent.push(body.status);
      current = { ...current, status: body.status };
      return HttpResponse.json(current);
    }),
  );
}

async function renderOrder(order: Order): Promise<void> {
  await renderWithQuery(
    <GestureHandlerRootView>
      <QueueDrainHost />
      <ActiveOrderScreen orderId={order.id} />
    </GestureHandlerRootView>,
  );
}

const button = (name: string | RegExp) => screen.findByRole("button", { name });
const depart = () => screen.getByRole("button", { name: "Depart to Delivery" });

beforeEach(() => {
  sent = [];
  jest.clearAllMocks();
  files.set(CACHE_PHOTO, "photo-bytes");
});

afterEach(() => onlineManager.setOnline(true));

describe("Pickup evidence: where it shows", () => {
  it.each([[atPickupOrder], [loadingOrder]])(
    "offers camera, gallery and document at the pickup, when %#",
    async (order) => {
      serveWorld(order);
      await renderOrder(order);

      expect(await screen.findByText("Pickup evidence")).toBeOnTheScreen();
      expect(await button("Take photo")).toBeOnTheScreen();
      expect(await button("Choose from gallery")).toBeOnTheScreen();
      expect(await button("Attach document")).toBeOnTheScreen();
    },
  );

  it("is not shown on the way to the pickup", async () => {
    serveWorld(enRoutePickupOrder);
    await renderOrder(enRoutePickupOrder);

    await button(/Arrived at Pickup/);

    expect(screen.queryByText("Pickup evidence")).toBeNull();
  });
});

describe("Pickup evidence: Depart to Delivery", () => {
  it("is blocked without evidence and says what to do", async () => {
    serveWorld(loadingOrder);
    await renderOrder(loadingOrder);

    expect(await screen.findByText(BLOCKED)).toBeOnTheScreen();
    expect(depart()).toBeDisabled();
  });

  it("does not block Start Loading", async () => {
    serveWorld(atPickupOrder);
    await renderOrder(atPickupOrder);

    await screen.findByText("Pickup evidence");

    expect(await button("Start Loading")).toBeEnabled();
    expect(screen.queryByText(BLOCKED)).toBeNull();
  });

  it("is free when the back already has a file", async () => {
    serveWorld(loadingOrder, [evidence()]);
    await renderOrder(loadingOrder);

    await screen.findByRole("button", { name: "Remove photo 1" });

    expect(depart()).toBeEnabled();
    expect(screen.queryByText(BLOCKED)).toBeNull();
  });

  it("stays blocked with a Try again when the list cannot be loaded", async () => {
    serveWorld(loadingOrder);
    server.use(
      http.get(apiUrl("/orders/:id/evidence"), () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );
    await renderOrder(loadingOrder);

    expect(await button("Try again")).toBeOnTheScreen();
    expect(depart()).toBeDisabled();
  });

  it("explains PICKUP_EVIDENCE_REQUIRED with the same words", async () => {
    serveWorld(loadingOrder, [evidence()]);
    server.use(
      http.post(apiUrl("/orders/:id/status"), () =>
        HttpResponse.json(
          {
            statusCode: 422,
            message: "Add a pickup photo or document",
            code: "PICKUP_EVIDENCE_REQUIRED",
          },
          { status: 422 },
        ),
      ),
    );
    await renderOrder(loadingOrder);
    await screen.findByRole("button", { name: "Remove photo 1" });

    await swipeNextStep(depart());

    expect(
      await screen.findByText(
        `Order ${loadingOrder.orderNumber} was not updated. ${BLOCKED}`,
      ),
    ).toBeOnTheScreen();
  });
});

describe("Pickup evidence: adding and removing", () => {
  it("uploads a camera photo after explaining the permission", async () => {
    serveWorld(loadingOrder);
    jest.mocked(takePhoto).mockResolvedValue({ kind: "picked", file: PHOTO });
    await renderOrder(loadingOrder);

    await fireEvent.press(await button("Take photo"));
    expect(
      screen.getByText(/TruckConnect needs the camera to photograph the load/),
    ).toBeOnTheScreen();
    expect(takePhoto).not.toHaveBeenCalled();
    await fireEvent.press(await button("Continue"));

    expect(await button("Remove photo 1")).toBeOnTheScreen();
    await waitFor(() => expect(sent).toEqual(["evidence"]));
    expect(screen.queryByText(BLOCKED)).toBeNull();
  });

  it("adds a gallery photo and a PDF, and shows both", async () => {
    serveWorld(loadingOrder);
    jest
      .mocked(pickFromGallery)
      .mockResolvedValue({ kind: "picked", file: PHOTO });
    jest.mocked(chooseFile).mockResolvedValue({
      kind: "picked",
      file: { ...PHOTO, name: "note.pdf", mimeType: "application/pdf" },
    });
    await renderOrder(loadingOrder);

    await fireEvent.press(await button("Choose from gallery"));
    await waitFor(() => expect(sent).toHaveLength(1));
    await fireEvent.press(await button("Attach document"));
    await waitFor(() => expect(sent).toHaveLength(2));

    expect(chooseFile).toHaveBeenCalledWith(["application/pdf"]);
  });

  it.each([
    ["a type the back does not take", { mimeType: "image/gif" }],
    ["more than 10 MB", { sizeBytes: 10_485_761 }],
  ])("refuses %s", async (_name, change) => {
    serveWorld(loadingOrder);
    jest
      .mocked(pickFromGallery)
      .mockResolvedValue({ kind: "picked", file: { ...PHOTO, ...change } });
    await renderOrder(loadingOrder);

    await fireEvent.press(await button("Choose from gallery"));

    expect(
      await screen.findByText(/Use a JPEG|larger than 10 MB/),
    ).toBeOnTheScreen();
    expect(useQueueStore.getState().actions).toEqual([]);
  });

  it("says how to allow the camera when it is denied", async () => {
    serveWorld(loadingOrder);
    jest.mocked(takePhoto).mockResolvedValue({ kind: "permission-denied" });
    const open = jest.spyOn(Linking, "openSettings").mockResolvedValue();
    await renderOrder(loadingOrder);

    await fireEvent.press(await button("Take photo"));
    await fireEvent.press(await button("Continue"));

    expect(await screen.findByText(/Camera access is off/)).toBeOnTheScreen();
    await fireEvent.press(await button("Open settings"));
    expect(open).toHaveBeenCalled();
  });

  it("says how to allow the photos when the gallery is denied", async () => {
    serveWorld(loadingOrder);
    jest
      .mocked(pickFromGallery)
      .mockResolvedValue({ kind: "permission-denied" });
    await renderOrder(loadingOrder);

    await fireEvent.press(await button("Choose from gallery"));

    expect(await screen.findByText(/Photo access is off/)).toBeOnTheScreen();
  });

  it("removes an uploaded file and blocks again", async () => {
    serveWorld(loadingOrder, [evidence()]);
    await renderOrder(loadingOrder);

    await fireEvent.press(await button("Remove photo 1"));

    expect(await screen.findByText(BLOCKED)).toBeOnTheScreen();
    expect(sent).toEqual(["delete ev-1"]);
  });

  it("says the file was not removed without signal", async () => {
    serveWorld(loadingOrder, [evidence()]);
    server.use(
      http.delete(apiUrl("/orders/:id/evidence/:evidenceId"), () =>
        HttpResponse.error(),
      ),
    );
    await renderOrder(loadingOrder);

    await fireEvent.press(await button("Remove photo 1"));

    expect(
      await screen.findByText("No connection. The file was not removed."),
    ).toBeOnTheScreen();
  });
});

describe("Pickup evidence: offline", () => {
  it("queues the file, shows it as pending, and sends it before the departure", async () => {
    serveWorld(loadingOrder);
    jest
      .mocked(pickFromGallery)
      .mockResolvedValue({ kind: "picked", file: PHOTO });
    await renderOrder(loadingOrder);
    await screen.findByText(BLOCKED);
    await act(() => onlineManager.setOnline(false));

    await fireEvent.press(await button("Choose from gallery"));
    expect(await screen.findByText("Pending sync")).toBeOnTheScreen();
    await swipeNextStep(depart());
    await waitFor(() =>
      expect(useQueueStore.getState().actions).toHaveLength(2),
    );
    expect(sent).toEqual([]);
    await act(() => onlineManager.setOnline(true));

    await waitFor(() => expect(sent).toEqual(["evidence", "IN_TRANSIT"]));
  });

  it("removes a file that has not been sent, from the queue and the phone", async () => {
    serveWorld(loadingOrder);
    jest
      .mocked(pickFromGallery)
      .mockResolvedValue({ kind: "picked", file: PHOTO });
    await renderOrder(loadingOrder);
    await screen.findByText(BLOCKED);
    await act(() => onlineManager.setOnline(false));
    await fireEvent.press(await button("Choose from gallery"));

    await fireEvent.press(await button("Remove photo 1"));

    expect(await screen.findByText(BLOCKED)).toBeOnTheScreen();
    expect(useQueueStore.getState().actions).toEqual([]);
    expect(
      [...files.keys()].filter((uri) => uri.includes("/evidence/")),
    ).toEqual([]);
  });
});

describe("Pickup evidence: removing while it is being sent", () => {
  it("hides it and keeps it queued until the back deletes it", async () => {
    serveWorld(loadingOrder);
    server.use(
      http.post(apiUrl("/orders/:id/evidence"), () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );
    jest
      .mocked(pickFromGallery)
      .mockResolvedValue({ kind: "picked", file: PHOTO });
    await renderOrder(loadingOrder);
    await fireEvent.press(await button("Choose from gallery"));
    await waitFor(() =>
      expect(useQueueStore.getState().actions[0]).toMatchObject({
        fileKey: "order-evidence/uploaded-key",
      }),
    );

    await fireEvent.press(await button("Remove photo 1"));

    expect(await screen.findByText(BLOCKED)).toBeOnTheScreen();
    expect(useQueueStore.getState().actions).toMatchObject([
      { kind: "evidence", isRemoved: true },
    ]);
  });
});

describe("Pickup evidence: a file and a step both rejected", () => {
  it("shows both notices", async () => {
    serveWorld(loadingOrder, [evidence()]);
    await renderOrder(loadingOrder);
    await screen.findByRole("button", { name: "Remove photo 1" });

    await act(() => {
      const { addNotice } = useQueueStore.getState();
      const notice = {
        subject: "order",
        orderId: loadingOrder.id,
        orderNumber: loadingOrder.orderNumber,
      } as const;
      addNotice({
        ...notice,
        filesDriverId: driverAccountFixture.id,
        message: "A file was not sent.",
      });
      addNotice({ ...notice, message: "The step was not saved." });
    });

    expect(await screen.findByText("A file was not sent.")).toBeOnTheScreen();
    expect(screen.getByText("The step was not saved.")).toBeOnTheScreen();
  });
});
