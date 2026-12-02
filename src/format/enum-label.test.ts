import { labelFor } from "./enum-label";

const labels = { ASSIGNED: "Assigned", DELIVERED: "Delivered" } as const;

describe("labelFor", () => {
  it("returns the label of a known value", () => {
    expect(labelFor(labels, "DELIVERED", "Unknown")).toBe("Delivered");
  });

  it("returns the fallback for a string the map does not have", () => {
    expect(labelFor(labels, "TELEPORTED", "Unknown")).toBe("Unknown");
  });

  it("does not read inherited keys as labels", () => {
    expect(labelFor(labels, "toString", "Unknown")).toBe("Unknown");
  });
});
