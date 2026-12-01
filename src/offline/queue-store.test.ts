import { waitFor } from "@testing-library/react-native";

import { files } from "@/test/file-system-double";
import { DRIVER_ID, queuedPod } from "@/test/queue-fixtures";

import { enqueue, useQueueStore } from "./queue-store";
import { noticeKeyOf } from "./types";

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
      subject: "order",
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

  describe("patch", () => {
    it("changes one action without mutating the list or the action", () => {
      const pod = queuedPod();
      const other = queuedPod({ orderId: "order-2" });
      useQueueStore.setState({ actions: [pod, other] });
      const before = useQueueStore.getState().actions;

      useQueueStore
        .getState()
        .patch(pod.id, { keys: { photo: "pod/photo-key", signature: null } });

      const after = useQueueStore.getState().actions;
      expect(after).not.toBe(before);
      expect(after[0]).toMatchObject({
        id: pod.id,
        keys: { photo: "pod/photo-key", signature: null },
      });
      expect(pod.keys).toEqual({ photo: null, signature: null });
      expect(after[1]).toBe(other);
    });

    it("keeps the patched keys in the file", async () => {
      const pod = queuedPod();
      useQueueStore.setState({ actions: [pod] });

      useQueueStore
        .getState()
        .patch(pod.id, { keys: { photo: "pod/photo-key", signature: null } });

      await waitFor(() =>
        expect(files.get(QUEUE_FILE)).toContain("pod/photo-key"),
      );
    });
  });
});

describe("queue notices", () => {
  const orderNotice = (message: string) => ({
    subject: "order" as const,
    orderId: "order-1",
    orderNumber: "TC-1001",
    message,
  });
  const incidentNotice = (message: string) => ({
    subject: "incident" as const,
    draftId: "draft-1",
    message,
  });

  beforeEach(() => useQueueStore.setState({ notices: [] }));

  it("derives the key from the subject", () => {
    expect(noticeKeyOf(orderNotice("m"))).toBe("order:order-1");
    expect(noticeKeyOf(incidentNotice("m"))).toBe("incident:draft-1");
  });

  it("replaces the notice with the same key", () => {
    const { addNotice } = useQueueStore.getState();
    addNotice(orderNotice("first"));
    addNotice(incidentNotice("other"));

    addNotice(orderNotice("second"));

    expect(useQueueStore.getState().notices).toEqual([
      incidentNotice("other"),
      orderNotice("second"),
    ]);
  });

  it("keeps an order notice and an incident notice that share an id apart", () => {
    const { addNotice } = useQueueStore.getState();
    addNotice(orderNotice("order"));
    addNotice({ subject: "incident", draftId: "order-1", message: "incident" });

    expect(useQueueStore.getState().notices).toHaveLength(2);
  });

  it("dismisses only the notice of that key", () => {
    const { addNotice, dismissNotice } = useQueueStore.getState();
    addNotice(orderNotice("order"));
    addNotice(incidentNotice("incident"));

    dismissNotice("incident:draft-1");

    expect(useQueueStore.getState().notices).toEqual([orderNotice("order")]);
  });
});
