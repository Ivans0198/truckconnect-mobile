import { waitFor } from "@testing-library/react-native";

import { files } from "@/test/file-system-double";
import { DRIVER_ID } from "@/test/queue-fixtures";

import { enqueue, useQueueStore } from "./queue-store";

const QUEUE_FILE = "file:///documents/offline-queue.json";

const payload = {
  kind: "order-status",
  orderId: "order-1",
  status: "AT_PICKUP",
} as const;

beforeEach(async () => {
  files.clear();
  useQueueStore.setState({ actions: [], notices: [] });
  await Promise.resolve();
  files.clear();
});

describe("queue store", () => {
  it("enqueues an action with the driver, the phone time and no attempts", () => {
    const action = enqueue(payload, DRIVER_ID);

    expect(action).toMatchObject({
      ...payload,
      driverId: DRIVER_ID,
      attempts: 0,
    });
    expect(Number.isNaN(Date.parse(action.createdAt))).toBe(false);
    expect(useQueueStore.getState().actions).toEqual([action]);
  });

  it("replaces the list instead of mutating it", () => {
    const before = useQueueStore.getState().actions;

    enqueue(payload, DRIVER_ID);

    expect(before).toEqual([]);
    expect(useQueueStore.getState().actions).not.toBe(before);
  });

  it("gives every action its own id", () => {
    const first = enqueue(payload, DRIVER_ID);
    const second = enqueue(payload, DRIVER_ID);

    expect(first.id).not.toBe(second.id);
  });

  it("writes the queue to offline-queue.json and reads it back", async () => {
    const action = enqueue(payload, DRIVER_ID);
    await waitFor(() => expect(files.get(QUEUE_FILE)).toContain(action.id));

    useQueueStore.setState({ actions: [] });
    await useQueueStore.persist.rehydrate();

    expect(useQueueStore.getState().actions).toEqual([action]);
  });

  it("sets an unreadable file aside by name and starts with an empty queue", async () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    files.set(QUEUE_FILE, "{ not json");

    await useQueueStore.persist.rehydrate();

    expect(useQueueStore.getState().actions).toEqual([]);
    expect(files.has(QUEUE_FILE)).toBe(false);
    const aside = [...files.keys()].filter((uri) =>
      /offline-queue\.corrupt-.+\.json$/.test(uri),
    );
    expect(aside).toHaveLength(1);
    expect(files.get(aside[0] as string)).toBe("{ not json");
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("does not persist the notices", async () => {
    useQueueStore.getState().addNotice({
      orderId: "order-1",
      orderNumber: "TC-1001",
      message: "Cancelled",
    });
    enqueue(payload, DRIVER_ID);
    await waitFor(() => expect(files.has(QUEUE_FILE)).toBe(true));

    expect(files.get(QUEUE_FILE)).not.toContain("Cancelled");
  });

  it("starts with an empty queue even when the unreadable file cannot be set aside", async () => {
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    files.set(QUEUE_FILE, "{ not json");
    const { File } = jest.requireMock("expo-file-system");
    const move = jest
      .spyOn(File.prototype, "move")
      .mockRejectedValue(new Error("disk full"));

    await useQueueStore.persist.rehydrate();

    expect(useQueueStore.getState().actions).toEqual([]);
    expect(useQueueStore.persist.hasHydrated()).toBe(true);
    move.mockRestore();
    logged.mockRestore();
  });
});
