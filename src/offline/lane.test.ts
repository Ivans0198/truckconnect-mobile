import { queuedIncident, queuedPod, queuedStatus } from "@/test/queue-fixtures";

import { laneOf } from "./lane";

describe("laneOf", () => {
  it("is the order id for a status change", () => {
    expect(laneOf(queuedStatus({ orderId: "order-7" }))).toBe("order-7");
  });

  it("is the order id for a POD", () => {
    expect(laneOf(queuedPod({ orderId: "order-9" }))).toBe("order-9");
  });

  it("is its own lane for an incident with an order", () => {
    const incident = queuedIncident({ id: "report-1", orderId: "order-7" });

    expect(laneOf(incident)).toBe("incident:report-1");
  });

  it("is its own lane for an incident without an order", () => {
    const incident = queuedIncident({ id: "report-2", orderId: null });

    expect(laneOf(incident)).toBe("incident:report-2");
  });
});
