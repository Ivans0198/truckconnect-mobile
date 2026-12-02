import {
  Text as NativeText,
  TextInput as NativeTextInput,
  type TextInputProps,
  type TextProps,
} from "react-native";

import { MAX_FONT_SCALE } from "@/theme/tokens";

import { scaleTextStyle } from "./font-scale";

export { MAX_FONT_SCALE };

// React Native 0.88 ya no admite `Text.defaultProps`: el tope de la letra se
// pone aquí, y el resto de la app importa este Text en vez del de react-native.
export function Text({ style, ...props }: TextProps): React.JSX.Element {
  return (
    <NativeText
      {...props}
      style={scaleTextStyle(style)}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
    />
  );
}

export function TextInput({
  style,
  ...props
}: TextInputProps): React.JSX.Element {
  return (
    <NativeTextInput
      {...props}
      style={scaleTextStyle(style)}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
    />
  );
}

// Una leyenda (hora de actualización, nota al pie) puede bajar de 16px. En web
// deja `data-caption`, que el chequeo de ergonomía de Playwright respeta.
export function Caption(props: TextProps): React.JSX.Element {
  return <Text {...props} {...{ dataSet: { caption: "true" } }} />;
}
