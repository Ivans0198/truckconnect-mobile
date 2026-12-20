import { cancelledOrder } from "@/test/order-fixtures";
import {
  queuedEvidence,
  queuedIncident,
  queuedPod,
  queuedStatus,
} from "@/test/queue-fixtures";

import {
  cancelDrain,
  classifyResult,
  drainQueue,
  QUEUE_RETRY_BASE_MS,
  QUEUE_RETRY_MAX_MS,
} from "./drain";
import { useQueueStore } from "./queue-store";
import type { QueuedAction, SendResult, Senders } from "./types";

const DRIVER = "driver-a";
const DONE: SendResult = { kind: "done" };
const RETRY: SendResult = { kind: "retry" };

function seed(...actions: QueuedAction[]): void {
  useQueueStore.setState({ actions, notices: [] });
}

const remainingIds = (): string[] =>
  useQueueStore.getState().actions.map((action) => action.id);

function sendersReturning(
  respond: (action: QueuedAction) => SendResult | Promise<SendResult>,
  sent: QueuedAction[] = [],
): Senders {
  const send = async (action: QueuedAction): Promise<SendResult> => {
    sent.push(action);
    return respond(action);
  };
  return {
    "order-status": send,
    pod: send,
    incident: send,
    evidence: send,
  };
}

afterEach(() => {
  cancelDrain();
  jest.useRealTimers();
});

describe("classifyResult", () => {
  it.each([200, 201, 204])("treats %i as done", (status) => {
    expect(classifyResult({ kind: "response", status })).toBe("done");
  });

  it.each([429, 500, 502, 503, 401])("treats %i as retry", (status) => {
    expect(classifyResult({ kind: "response", status })).toBe("retry");
  });

  it("treats a missing network as retry", () => {
    expect(classifyResult({ kind: "network-error" })).toBe("retry");
  });

  it.each([400, 403, 404, 409, 422])("treats %i as rejected", (status) => {
    expect(classifyResult({ kind: "response", status })).toBe("rejected");
  });
});

describe("drainQueue", () => {
  it("sends the changes one at a time in the order they were made", async () => {
    const late = queuedStatus({
      driverId: DRIVER,
      status: "LOADING",
      createdAt: "2026-11-26T22:30:00.000Z",
    });
    const early = queuedStatus({
      driverId: DRIVER,
      status: "AT_PICKUP",
      createdAt: "2026-11-26T22:15:00.000Z",
    });
    seed(late, early);
    const sent: QueuedAction[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const senders = sendersReturning(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await Promise.resolve();
      inFlight -= 1;
      return DONE;
    }, sent);

    await drainQueue({ driverId: DRIVER, senders, isOnline: () => true });

    expect(sent.map((action) => action.id)).toEqual([early.id, late.id]);
    expect(maxInFlight).toBe(1);
    expect(remainingIds()).toEqual([]);
  });

  it("sends nothing while offline and keeps everything queued", async () => {
    const action = queuedStatus({ driverId: DRIVER });
    seed(action);
    const sent: QueuedAction[] = [];

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(() => DONE, sent),
      isOnline: () => false,
    });

    expect(sent).toEqual([]);
    expect(remainingIds()).toEqual([action.id]);
  });

  it("sends only the changes of the driver of the session", async () => {
    const mine = queuedStatus({ driverId: DRIVER });
    const theirs = queuedStatus({ driverId: "driver-b" });
    seed(theirs, mine);
    const sent: QueuedAction[] = [];

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(() => DONE, sent),
      isOnline: () => true,
    });

    expect(sent.map((action) => action.id)).toEqual([mine.id]);
    expect(remainingIds()).toEqual([theirs.id]);
  });

  it("does not start a second drain while one is running", async () => {
    seed(queuedStatus({ driverId: DRIVER }));
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const sent: QueuedAction[] = [];
    const deps = {
      driverId: DRIVER,
      senders: sendersReturning(async () => {
        await gate;
        return DONE;
      }, sent),
      isOnline: () => true,
    };

    const first = drainQueue(deps);
    await drainQueue(deps);
    release();
    await first;

    expect(sent).toHaveLength(1);
  });

  it("picks up a change queued while it was draining", async () => {
    const first = queuedStatus({ driverId: DRIVER, status: "AT_PICKUP" });
    seed(first);
    const sent: QueuedAction[] = [];
    const senders = sendersReturning((action) => {
      if (action.id === first.id) {
        useQueueStore
          .getState()
          .add(queuedStatus({ driverId: DRIVER, status: "LOADING" }));
      }
      return DONE;
    }, sent);

    await drainQueue({ driverId: DRIVER, senders, isOnline: () => true });

    expect(
      sent.map((action) => action.kind === "order-status" && action.status),
    ).toEqual(["AT_PICKUP", "LOADING"]);
  });

  it("keeps a change that fails for a temporary reason and counts the attempt", async () => {
    jest.useFakeTimers();
    const action = queuedStatus({ driverId: DRIVER });
    seed(action);

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(() => RETRY),
      isOnline: () => true,
    });

    expect(useQueueStore.getState().actions).toEqual([
      { ...action, attempts: 1 },
    ]);
  });

  it.each([
    ["had no network", { kind: "retry", offline: true }, true],
    ["got an answer from the server", { kind: "retry" }, false],
  ] as [string, SendResult, boolean][])(
    "gives the changes of an order their tap time only if the first attempt %s (#215)",
    async (_case, result, hasTime) => {
      jest.useFakeTimers();
      const first = queuedStatus({ driverId: DRIVER, status: "AT_PICKUP" });
      const second = queuedStatus({ driverId: DRIVER, status: "LOADING" });
      seed(first, second);

      await drainQueue({
        driverId: DRIVER,
        senders: sendersReturning(() => result),
        isOnline: () => true,
      });

      const times = useQueueStore
        .getState()
        .actions.map(
          (action) =>
            action.kind !== "incident" &&
            action.kind !== "evidence" &&
            action.occurredAt,
        );
      expect(times).toEqual(
        hasTime ? [first.createdAt, second.createdAt] : [undefined, undefined],
      );
    },
  );

  it("does not send a later change of an order whose earlier change is waiting", async () => {
    jest.useFakeTimers();
    const first = queuedStatus({ driverId: DRIVER, status: "AT_PICKUP" });
    const second = queuedStatus({ driverId: DRIVER, status: "LOADING" });
    seed(first, second);
    const sent: QueuedAction[] = [];

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(() => RETRY, sent),
      isOnline: () => true,
    });

    expect(sent.map((action) => action.id)).toEqual([first.id]);
  });

  it("still sends the changes of another order when one order is waiting", async () => {
    jest.useFakeTimers();
    const stuck = queuedStatus({ driverId: DRIVER, orderId: "order-1" });
    const free = queuedStatus({ driverId: DRIVER, orderId: "order-2" });
    seed(stuck, free);
    const sent: QueuedAction[] = [];

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(
        (action) => (action.orderId === "order-1" ? RETRY : DONE),
        sent,
      ),
      isOnline: () => true,
    });

    expect(remainingIds()).toEqual([stuck.id]);
  });

  it("retries after a growing wait, up to a ceiling, and never gives up", async () => {
    jest.useFakeTimers();
    const action = queuedStatus({ driverId: DRIVER });
    seed(action);
    const sent: QueuedAction[] = [];
    const deps = {
      driverId: DRIVER,
      senders: sendersReturning(() => RETRY, sent),
      isOnline: () => true,
    };
    await drainQueue(deps);
    expect(sent).toHaveLength(1);

    const waits: number[] = [];
    let wait = QUEUE_RETRY_BASE_MS;
    for (let round = 2; round <= 8; round += 1) {
      await jest.advanceTimersByTimeAsync(wait - 1);
      expect(sent).toHaveLength(round - 1);
      await jest.advanceTimersByTimeAsync(1);
      expect(sent).toHaveLength(round);
      waits.push(wait);
      wait = Math.min(wait * 2, QUEUE_RETRY_MAX_MS);
    }

    expect(waits).toEqual([
      5_000, 10_000, 20_000, 40_000, 80_000, 120_000, 120_000,
    ]);
    expect(remainingIds()).toEqual([action.id]);
    expect(useQueueStore.getState().actions[0]?.attempts).toBe(8);
  });

  it("stops retrying once the queue is cancelled", async () => {
    jest.useFakeTimers();
    seed(queuedStatus({ driverId: DRIVER }));
    const sent: QueuedAction[] = [];
    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(() => RETRY, sent),
      isOnline: () => true,
    });

    cancelDrain();
    await jest.advanceTimersByTimeAsync(QUEUE_RETRY_MAX_MS);

    expect(sent).toHaveLength(1);
  });

  it("treats a sender that throws as a temporary failure", async () => {
    jest.useFakeTimers();
    const logged = jest.spyOn(console, "error").mockImplementation(() => {});
    const action = queuedStatus({ driverId: DRIVER });
    seed(action);

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(() => {
        throw new Error("boom");
      }),
      isOnline: () => true,
    });

    expect(remainingIds()).toEqual([action.id]);
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });

  it("drops a rejected change and the later ones of its order, and leaves a notice", async () => {
    const rejected = queuedStatus({ driverId: DRIVER, status: "AT_PICKUP" });
    const later = queuedStatus({ driverId: DRIVER, status: "LOADING" });
    const other = queuedStatus({ driverId: DRIVER, orderId: "order-2" });
    seed(rejected, later, other);
    const notice = {
      subject: "order" as const,
      orderId: "order-1",
      orderNumber: "TC-1001",
      message: "Order TC-1001 was cancelled.",
    };
    const sent: QueuedAction[] = [];

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(
        (action) =>
          action.orderId === "order-1"
            ? { kind: "rejected", notice, order: null }
            : DONE,
        sent,
      ),
      isOnline: () => true,
    });

    expect(sent.map((action) => action.id)).toEqual([rejected.id, other.id]);
    expect(remainingIds()).toEqual([]);
    expect(useQueueStore.getState().notices).toEqual([notice]);
  });

  it("hands the dropped changes and the real order to onDropped", async () => {
    const rejected = queuedStatus({ driverId: DRIVER, orderId: "order-1" });
    const dragged = queuedPod({ driverId: DRIVER, orderId: "order-1" });
    const other = queuedPod({ driverId: DRIVER, orderId: "order-2" });
    seed(rejected, dragged, other);
    const notice = {
      subject: "order" as const,
      orderId: "order-1",
      orderNumber: "TC-1001",
      message: "Order TC-1001 was cancelled.",
    };
    const order = { ...cancelledOrder, id: "order-1" };
    const onDropped = jest.fn();

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning((action) =>
        action.orderId === "order-1"
          ? { kind: "rejected", notice, order }
          : DONE,
      ),
      isOnline: () => true,
      onDropped,
    });

    expect(onDropped).toHaveBeenCalledTimes(1);
    expect(onDropped).toHaveBeenCalledWith(
      [rejected, dragged],
      order,
      undefined,
    );
  });

  it("does not call onDropped for a change that was sent", async () => {
    seed(queuedStatus({ driverId: DRIVER }));
    const onDropped = jest.fn();

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(() => DONE),
      isOnline: () => true,
      onDropped,
    });

    expect(onDropped).not.toHaveBeenCalled();
  });

  it("calls onSettled after each change leaves the queue", async () => {
    seed(queuedStatus({ driverId: DRIVER }));
    const onSettled = jest.fn();

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(() => DONE),
      isOnline: () => true,
      onSettled,
    });

    expect(onSettled).toHaveBeenCalledTimes(1);
  });
});

describe("drainQueue: lanes", () => {
  const REJECTED_INCIDENT: SendResult = {
    kind: "rejected",
    notice: { subject: "incident", draftId: "x", message: "Not accepted" },
    order: null,
  };

  it("keeps the status change of order X when an incident of order X is rejected", async () => {
    const incident = queuedIncident({
      driverId: DRIVER,
      orderId: "order-X",
      createdAt: "2026-11-26T22:00:00.000Z",
    });
    const status = queuedStatus({
      driverId: DRIVER,
      orderId: "order-X",
      createdAt: "2026-11-26T22:10:00.000Z",
    });
    seed(incident, status);
    const sent: QueuedAction[] = [];

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(
        (action) => (action.kind === "incident" ? REJECTED_INCIDENT : RETRY),
        sent,
      ),
      isOnline: () => true,
    });

    expect(remainingIds()).toEqual([status.id]);
  });

  it("sends an incident of order X while a status change of X is retrying", async () => {
    const status = queuedStatus({
      driverId: DRIVER,
      orderId: "order-X",
      createdAt: "2026-11-26T22:00:00.000Z",
    });
    const incident = queuedIncident({
      driverId: DRIVER,
      orderId: "order-X",
      createdAt: "2026-11-26T22:10:00.000Z",
    });
    seed(status, incident);
    const sent: QueuedAction[] = [];

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning(
        (action) => (action.kind === "incident" ? DONE : RETRY),
        sent,
      ),
      isOnline: () => true,
    });

    expect(sent.map((action) => action.id)).toEqual([status.id, incident.id]);
    expect(remainingIds()).toEqual([status.id]);
  });

  it("does not make an incident wait for another incident that is retrying", async () => {
    const first = queuedIncident({
      driverId: DRIVER,
      createdAt: "2026-11-26T22:00:00.000Z",
    });
    const second = queuedIncident({
      driverId: DRIVER,
      createdAt: "2026-11-26T22:10:00.000Z",
    });
    seed(first, second);

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning((action) =>
        action.id === first.id ? RETRY : DONE,
      ),
      isOnline: () => true,
    });

    expect(remainingIds()).toEqual([first.id]);
  });

  it("does not drop another incident when one is rejected", async () => {
    const first = queuedIncident({
      driverId: DRIVER,
      orderId: "order-X",
      createdAt: "2026-11-26T22:00:00.000Z",
    });
    const second = queuedIncident({
      driverId: DRIVER,
      orderId: "order-X",
      createdAt: "2026-11-26T22:10:00.000Z",
    });
    seed(first, second);

    await drainQueue({
      driverId: DRIVER,
      senders: sendersReturning((action) =>
        action.id === first.id ? REJECTED_INCIDENT : RETRY,
      ),
      isOnline: () => true,
    });

    expect(remainingIds()).toEqual([second.id]);
  });
});

describe("drainQueue with evidence", () => {
  const notice = {
    subject: "order",
    orderId: "order-1",
    orderNumber: "TC-1",
    message: "Not sent.",
  } as const;

  it("drops only the rejected file and goes on with its order", async () => {
    const file = queuedEvidence({ driverId: DRIVER, orderId: "order-1" });
    const step = queuedStatus({
      driverId: DRIVER,
      status: "IN_TRANSIT",
      createdAt: "2026-11-26T23:00:00.000Z",
    });
    seed(file, step);
    const sent: QueuedAction[] = [];
    const senders = sendersReturning(
      (action) =>
        action.kind === "evidence"
          ? { kind: "rejected", notice, order: null, onlyThis: true }
          : DONE,
      sent,
    );

    await drainQueue({ driverId: DRIVER, senders, isOnline: () => true });

    expect(sent.map((action) => action.id)).toEqual([file.id, step.id]);
    expect(remainingIds()).toEqual([]);
  });

  it("says in the notice that the files behind a rejected step were not sent", async () => {
    const step = queuedStatus({
      driverId: DRIVER,
      createdAt: "2026-11-26T22:00:00.000Z",
    });
    const file = queuedEvidence({ driverId: DRIVER, orderId: "order-1" });
    seed(step, file);
    const onDropped = jest.fn();
    const senders = sendersReturning(() => ({
      kind: "rejected",
      notice,
      order: null,
    }));

    await drainQueue({
      driverId: DRIVER,
      senders,
      isOnline: () => true,
      onDropped,
    });

    expect(useQueueStore.getState().notices).toEqual([
      {
        ...notice,
        message: "Not sent. The photos or documents you added were not sent.",
      },
    ]);
    expect(onDropped.mock.calls[0]?.[0]).toHaveLength(2);
  });
});
