import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import {
  colors,
  fontFamily,
  fontSize,
  palette,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

const ARROW_PATH = "M14 5l7 7m0 0l-7 7m7-7H3";
const ARROW_SIZE = 24;
const ARROW_STROKE = 2.5;

// Tras cada toque el botón descansa un momento: la pantalla ya muestra el paso
// siguiente y un segundo toque seguido lo saltaría.
export const NEXT_STEP_LOCK_MS = 1500;

type NextStepButtonProps = {
  label: string;
  onPress: () => void;
};

// El botón verde grande del mockup 03. El cambio se guarda en el teléfono al
// instante, así que no tiene estado de espera; solo el descanso corto tras el toque.
export function NextStepButton({
  label,
  onPress,
}: NextStepButtonProps): React.JSX.Element {
  const [isLocked, setIsLocked] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const handlePress = (): void => {
    if (isLocked) return;
    setIsLocked(true);
    timer.current = setTimeout(() => setIsLocked(false), NEXT_STEP_LOCK_MS);
    onPress();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: isLocked }}
      disabled={isLocked}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.button,
        isLocked && styles.locked,
        pressed && styles.dimmed,
      ]}
    >
      <View>
        <Text style={styles.kicker}>Next step</Text>
        <Text style={styles.label}>{label}</Text>
      </View>
      <Svg width={ARROW_SIZE} height={ARROW_SIZE} viewBox="0 0 24 24">
        <Path
          d={ARROW_PATH}
          fill="none"
          stroke={colors.onPrimary}
          strokeWidth={ARROW_STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: palette.emerald700,
  },
  dimmed: { opacity: 0.85 },
  locked: { opacity: 0.6 },
  kicker: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: palette.emerald100,
    textTransform: "uppercase",
  },
  label: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
});
