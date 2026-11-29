import { formatAud } from "./money";

describe("formatAud", () => {
  it.each([
    [33_600, "$336.00"],
    [0, "$0.00"],
    [123_450, "$1,234.50"],
  ])("formats %i cents as %s", (cents, text) => {
    expect(formatAud(cents)).toBe(text);
  });
});
