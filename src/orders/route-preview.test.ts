import { projectRoute } from "./route-preview";

const BOX = { width: 360, height: 160, margin: 40 };

function isInside(point: { x: number; y: number }): boolean {
  return (
    point.x >= BOX.margin &&
    point.x <= BOX.width - BOX.margin &&
    point.y >= BOX.margin &&
    point.y <= BOX.height - BOX.margin
  );
}

describe("projectRoute", () => {
  it("puts pickup and delivery inside the box, north up", () => {
    const { pickup, delivery } = projectRoute(
      { lat: -37.8, lng: 144.78 },
      { lat: -37.7, lng: 144.96 },
      BOX,
    );

    expect(isInside(pickup)).toBe(true);
    expect(isInside(delivery)).toBe(true);
    expect(delivery.x).toBeGreaterThan(pickup.x);
    expect(delivery.y).toBeLessThan(pickup.y);
  });

  it("uses the whole span inside the margins", () => {
    const { pickup, delivery } = projectRoute(
      { lat: -37.8, lng: 144.78 },
      { lat: -37.7, lng: 144.96 },
      BOX,
    );

    expect(pickup).toEqual({ x: 40, y: 120 });
    expect(delivery).toEqual({ x: 320, y: 40 });
  });

  it("centers both points when the coordinates are equal", () => {
    const { pickup, delivery } = projectRoute(
      { lat: -37.8, lng: 144.78 },
      { lat: -37.8, lng: 144.78 },
      BOX,
    );

    expect(pickup).toEqual({ x: 180, y: 80 });
    expect(delivery).toEqual({ x: 180, y: 80 });
  });

  it("keeps the points inside when they share the same latitude", () => {
    const { pickup, delivery } = projectRoute(
      { lat: -37.8, lng: 144.7 },
      { lat: -37.8, lng: 145 },
      BOX,
    );

    expect(isInside(pickup)).toBe(true);
    expect(isInside(delivery)).toBe(true);
    expect(pickup.y).toBe(80);
    expect(delivery.y).toBe(80);
  });

  it("keeps the points inside when they share the same longitude", () => {
    const { pickup, delivery } = projectRoute(
      { lat: -37.9, lng: 144.9 },
      { lat: -37.7, lng: 144.9 },
      BOX,
    );

    expect(isInside(pickup)).toBe(true);
    expect(isInside(delivery)).toBe(true);
    expect(pickup.x).toBe(180);
    expect(delivery.x).toBe(180);
  });
});
