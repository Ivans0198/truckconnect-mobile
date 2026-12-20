import { arrivalCheckOf, arrivalBlockedReason } from "./arrival";

const site = { lat: -37.8, lng: 144.78, address: "42 Boundary Rd" };
// Un grado de latitud son unos 111 195 m.
const north = (meters: number, accuracy?: number) => ({
  lat: site.lat + meters / 111_195,
  lng: site.lng,
  ...(accuracy === undefined ? {} : { accuracy }),
});

describe("arrivalCheckOf", () => {
  it("allows the arrival within the radius", () => {
    expect(arrivalCheckOf(north(299), site, 300).kind).toBe("on-site");
  });

  it("blocks the arrival beyond the radius", () => {
    expect(arrivalCheckOf(north(320), site, 300).kind).toBe("far");
  });

  it("counts the accuracy in the driver's favour", () => {
    expect(arrivalCheckOf(north(350, 60), site, 300).kind).toBe("on-site");
  });

  it("discounts at most 100 m of accuracy, as the API does", () => {
    expect(arrivalCheckOf(north(450, 5000), site, 300).kind).toBe("far");
  });

  it("is unknown without a position", () => {
    expect(arrivalCheckOf(null, site, 300).kind).toBe("unknown");
  });
});

describe("arrivalBlockedReason", () => {
  it("says the distance in km from one kilometre", () => {
    const check = arrivalCheckOf(north(12_500), site, 300);

    expect(arrivalBlockedReason(check, site)).toBe(
      "You're 12.5 km from 42 Boundary Rd",
    );
  });

  it("says the distance in metres under one kilometre", () => {
    const check = arrivalCheckOf(north(450), site, 300);

    expect(arrivalBlockedReason(check, site)).toBe(
      "You're 450 m from 42 Boundary Rd",
    );
  });

  it("asks to turn on location without a position", () => {
    expect(arrivalBlockedReason({ kind: "unknown" }, site)).toBe(
      "Turn on location to confirm your arrival",
    );
  });

  it("has no reason on site", () => {
    expect(arrivalBlockedReason({ kind: "on-site" }, site)).toBeNull();
  });
});
