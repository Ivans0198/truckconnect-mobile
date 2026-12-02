import type { StyleProp, TextStyle } from "react-native";

// En Android la letra del sistema escala sola y `maxFontSizeMultiplier` pone
// el tope; aquí no hay nada que hacer.
export function scaleTextStyle(
  style: StyleProp<TextStyle>,
): StyleProp<TextStyle> {
  return style;
}
