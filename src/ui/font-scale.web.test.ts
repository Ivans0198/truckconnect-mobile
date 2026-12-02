import { MAX_FONT_SCALE } from "@/theme/tokens";

import { parseFontScale, scaleTextStyle } from "./font-scale.web";

describe("parseFontScale", () => {
  it("reads ?fontScale=1.3", () => {
    expect(parseFontScale("?fontScale=1.3")).toBe(1.3);
  });

  it("limits ?fontScale=2 to MAX_FONT_SCALE", () => {
    expect(parseFontScale("?fontScale=2")).toBe(MAX_FONT_SCALE);
  });

  it("is 1 without the parameter", () => {
    expect(parseFontScale("")).toBe(1);
    expect(parseFontScale("?other=1.3")).toBe(1);
  });

  it.each(["abc", "", "0", "-1", "NaN", "Infinity"])(
    "is 1 for the invalid value %p",
    (value) => {
      expect(parseFontScale(`?fontScale=${value}`)).toBe(1);
    },
  );
});

describe("scaleTextStyle", () => {
  it("multiplies fontSize and lineHeight by the scale", () => {
    expect(scaleTextStyle({ fontSize: 16, lineHeight: 20 }, 1.3)).toEqual({
      fontSize: 20.8,
      lineHeight: 26,
    });
  });

  it("leaves a style without sizes as it was", () => {
    expect(scaleTextStyle({ color: "red" }, 1.3)).toEqual({ color: "red" });
  });

  it("returns the style untouched at scale 1", () => {
    const style = { fontSize: 16 };

    expect(scaleTextStyle(style, 1)).toBe(style);
  });
});
