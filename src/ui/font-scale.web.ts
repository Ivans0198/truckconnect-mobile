import { StyleSheet, type StyleProp, type TextStyle } from "react-native";

import { MAX_FONT_SCALE } from "@/theme/tokens";

const NO_SCALE = 1;
const FONT_SCALE_PARAM = "fontScale";

// react-native-web no escala el texto con la letra del sistema. Playwright
// pide `?fontScale=1.3` para capturar cada pantalla al tope (FR-016); el
// bundle de web no llega a ningún conductor.
export function parseFontScale(search: string): number {
  const raw = new URLSearchParams(search).get(FONT_SCALE_PARAM);
  if (raw === null) return NO_SCALE;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return NO_SCALE;
  return Math.min(value, MAX_FONT_SCALE);
}

const fontScale = parseFontScale(globalThis.location?.search ?? "");

export function scaleTextStyle(
  style: StyleProp<TextStyle>,
  scale: number = fontScale,
): StyleProp<TextStyle> {
  if (scale === NO_SCALE) return style;
  const flat = StyleSheet.flatten(style) ?? {};
  const { fontSize, lineHeight } = flat;
  return {
    ...flat,
    ...(fontSize === undefined ? {} : { fontSize: fontSize * scale }),
    ...(lineHeight === undefined ? {} : { lineHeight: lineHeight * scale }),
  };
}
