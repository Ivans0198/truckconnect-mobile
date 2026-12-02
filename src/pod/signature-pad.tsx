import { useMemo } from "react";
import {
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path, Rect } from "react-native-svg";

import {
  colors,
  fontFamily,
  fontSize,
  palette,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { SIGNATURE_PAD_HEIGHT, SIGNATURE_STROKE_WIDTH } from "./constants";
import { pathOf, type Stroke } from "./strokes";

export type { Stroke } from "./strokes";

type SignaturePadProps = {
  strokes: Stroke[];
  onStrokesChange: React.Dispatch<React.SetStateAction<Stroke[]>>;
  // La firma ya guardada (al volver de "Retake"): se ve hasta que el
  // conductor la borra o firma de nuevo.
  savedUri: string | null;
  onClearSaved: () => void;
  svgRef: React.RefObject<Svg | null>;
  onLayoutSize: (size: { width: number; height: number }) => void;
  // El pad avisa cuando un dedo está dibujando, para que el scroll no lo gane.
  onDrawingChange?: (isDrawing: boolean) => void;
  showEmptyError: boolean;
};

// El recuadro de firma del mockup 04: "Customer signature", "Clear" y el
// recuadro. Los trazos los guarda quien lo usa (R2).
export function SignaturePad({
  strokes,
  onStrokesChange,
  savedUri,
  onClearSaved,
  svgRef,
  onLayoutSize,
  onDrawingChange,
  showEmptyError,
}: SignaturePadProps): React.JSX.Element {
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        // Mientras se firma, ni el scroll ni nadie le quita el dedo.
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (event) => {
          // Firmar de nuevo reemplaza la firma que se había guardado.
          onClearSaved();
          onDrawingChange?.(true);
          const { locationX: x, locationY: y } = event.nativeEvent;
          onStrokesChange((all) => [...all, [{ x, y }]]);
        },
        onPanResponderMove: (event) => {
          const { locationX: x, locationY: y } = event.nativeEvent;
          onStrokesChange((all) => {
            const current = all.at(-1);
            if (current === undefined) return all;
            return [...all.slice(0, -1), [...current, { x, y }]];
          });
        },
        onPanResponderRelease: () => onDrawingChange?.(false),
        onPanResponderTerminate: () => onDrawingChange?.(false),
      }),
    [onStrokesChange, onClearSaved, onDrawingChange],
  );

  function onLayout({ nativeEvent }: LayoutChangeEvent): void {
    onLayoutSize({
      width: nativeEvent.layout.width,
      height: nativeEvent.layout.height,
    });
  }

  const isEmpty = strokes.length === 0 && savedUri === null;

  function clear(): void {
    onStrokesChange([]);
    onClearSaved();
  }

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.titles}>
          <Text accessibilityRole="header" style={styles.title}>
            Customer signature
          </Text>
          <Text style={styles.subtitle}>Have the receiver sign below</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear"
          onPress={clear}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <Text style={styles.clearText}>Clear</Text>
        </Pressable>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel="Signature pad"
        accessibilityHint="Draw the signature with a finger"
        onLayout={onLayout}
        style={[styles.pad, showEmptyError && isEmpty && styles.padError]}
        {...responder.panHandlers}
      >
        {savedUri === null ? null : (
          <Image
            accessibilityLabel="Saved signature"
            source={{ uri: savedUri }}
            resizeMode="contain"
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
        )}
        <Svg
          ref={svgRef}
          width="100%"
          height={SIGNATURE_PAD_HEIGHT}
          pointerEvents="none"
        >
          <Rect
            width="100%"
            height="100%"
            fill={colors.surface}
            fillOpacity={savedUri === null ? 1 : 0}
          />
          {strokes.map((stroke, index) => (
            <Path
              // Los trazos solo se agregan al final: el índice es estable.
              key={index}
              testID="signature-stroke"
              d={pathOf(stroke)}
              stroke={colors.text}
              strokeWidth={SIGNATURE_STROKE_WIDTH}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ))}
        </Svg>
        {isEmpty ? (
          <Text pointerEvents="none" style={styles.hint}>
            Sign here
          </Text>
        ) : null}
      </View>
      {showEmptyError && isEmpty ? (
        <Text accessibilityLiveRegion="assertive" style={styles.error}>
          Ask the receiver to sign
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  titles: { flex: 1 },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  clear: {
    minWidth: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: palette.slate100,
  },
  clearText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  pressed: { opacity: 0.6 },
  pad: {
    height: SIGNATURE_PAD_HEIGHT,
    overflow: "hidden",
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: palette.blue200,
    backgroundColor: colors.surface,
  },
  padError: { borderColor: semantic.danger.accent },
  hint: {
    position: "absolute",
    bottom: spacing.sm,
    alignSelf: "center",
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  error: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
