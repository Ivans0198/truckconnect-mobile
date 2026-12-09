import {
  colors,
  semantic,
  radius,
  shadow,
  brandGradient,
  cameraColors,
  loginOverlay,
  scrim,
  palette,
} from "./tokens";

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel((n >> 16) & 255) +
    0.7152 * channel((n >> 8) & 255) +
    0.0722 * channel(n & 255)
  );
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const PAIRS: [string, string, string][] = [
  ["text/background", colors.text, colors.background],
  ["textMuted/background", colors.textMuted, colors.background],
  ["textMuted/surface", colors.textMuted, colors.surface],
  ["onPrimary/primary", colors.onPrimary, colors.primary],
  ["primary/primaryTint", colors.primary, colors.primaryTint],
  [
    "success.text/success.background",
    semantic.success.text,
    semantic.success.background,
  ],
  [
    "warning.text/warning.background",
    semantic.warning.text,
    semantic.warning.background,
  ],
  [
    "warning.text/warning.backgroundSoft",
    semantic.warning.text,
    semantic.warning.backgroundSoft,
  ],
  ["onPrimary/warning.action", colors.onPrimary, semantic.warning.action],
  ["info.text/info.background", semantic.info.text, semantic.info.background],
  [
    "danger.text/danger.background",
    semantic.danger.text,
    semantic.danger.background,
  ],
  ["danger.text/surface", semantic.danger.text, colors.surface],
];

const OLD_BLUES = [
  "#2563EB",
  "#1D4ED8",
  "#3B82F6",
  "#1E40AF",
  "#0284C7",
  "#0369A1",
  "#075985",
  "#0C4A6E",
];

function flatten(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(flatten);
  }
  return [];
}

describe("contrast of the token pairs", () => {
  it.each(PAIRS)("%s passes 4.5:1", (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("does not list the success and warning accents as text pairs", () => {
    const fgs = PAIRS.map(([, fg]) => fg.toUpperCase());
    expect(fgs).not.toContain("#1F9D6B");
    expect(fgs).not.toContain("#E8820C");
  });
});

describe("roles", () => {
  it("uses the green accent", () => {
    expect(colors.primary).toBe("#0F5C42");
  });

  it("has the new roles", () => {
    expect(colors.primaryTint).toBeDefined();
    expect(colors.surfaceMuted).toBeDefined();
    expect(semantic.warning.backgroundSoft).toBeDefined();
    expect(semantic.warning.action).toBeDefined();
  });

  it("has the new radii and the card shadow", () => {
    expect(radius.chip).toBe(14);
    expect(radius.card).toBe(24);
    expect(radius.hero).toBe(28);
    expect(radius.full).toBe(9999);
    expect(shadow.card).toBeDefined();
  });

  it("exports none of the previous accent blues", () => {
    const values = flatten([
      colors,
      semantic,
      brandGradient,
      cameraColors,
      loginOverlay,
      scrim,
      palette,
    ]).map((v) => v.toUpperCase());
    for (const blue of OLD_BLUES) {
      expect(values).not.toContain(blue);
    }
  });
});
