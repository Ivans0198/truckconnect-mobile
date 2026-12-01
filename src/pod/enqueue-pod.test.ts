import { useQueueStore } from "@/offline/queue-store";
import { podPhotoFile, podSignatureFile } from "@/test/order-fixtures";
import { DRIVER_ID } from "@/test/queue-fixtures";

import { enqueuePod } from "./enqueue-pod";

const input = {
  orderId: "order-AT_DELIVERY",
  files: { photo: podPhotoFile, signature: podSignatureFile },
  receiver: { name: "Pat Receiving", role: null },
  notes: null,
  location: null,
  keys: { photo: null, signature: null },
};

beforeEach(() => useQueueStore.setState({ actions: [], notices: [] }));

describe("enqueuePod", () => {
  it("queues a pod action with the files, the receiver and the keys", () => {
    const action = enqueuePod(input, DRIVER_ID);

    expect(action).toMatchObject({
      ...input,
      kind: "pod",
      driverId: DRIVER_ID,
    });
    expect(useQueueStore.getState().actions).toEqual([action]);
  });

  it("does not add a second POD of the same order and returns the first (FR-029)", () => {
    const first = enqueuePod(input, DRIVER_ID);

    const second = enqueuePod(
      { ...input, notes: "a different note" },
      DRIVER_ID,
    );

    expect(second).toBe(first);
    expect(useQueueStore.getState().actions).toHaveLength(1);
  });

  it("queues the POD of another order or of another driver", () => {
    enqueuePod(input, DRIVER_ID);

    enqueuePod({ ...input, orderId: "order-2" }, DRIVER_ID);
    enqueuePod(input, "another-driver");

    expect(useQueueStore.getState().actions).toHaveLength(3);
  });

  it("keeps the notices when a notice is closed: the files are not touched", () => {
    const action = enqueuePod(input, DRIVER_ID);
    useQueueStore.getState().addNotice({
      subject: "order",
      orderId: input.orderId,
      orderNumber: "TC-1",
      message: "m",
    });

    useQueueStore.getState().dismissNotice(`order:${input.orderId}`);

    expect(useQueueStore.getState().actions).toEqual([action]);
    expect(action.files.photo.uri).toBe(podPhotoFile.uri);
  });
});
