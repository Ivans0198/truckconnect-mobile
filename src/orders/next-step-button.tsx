import { Pressable, StyleSheet, Text, View } from "react-native";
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
const BUSY_LABEL = "Updating...";

type NextStepButtonProps = {
  label: string;
  isBusy: boolean;
  onPress: () => void;
};

// El botón verde grande del mockup 03. Mientras el cambio viaja no acepta otro
// toque y lo dice en texto, no solo con el color.
export function NextStepButton({
  label,
  isBusy,
  onPress,
}: NextStepButtonProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: isBusy }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        (pressed || isBusy) && styles.dimmed,
      ]}
    >
      <View>
        <Text style={styles.kicker}>Next step</Text>
        <Text style={styles.label}>{isBusy ? BUSY_LABEL : label}</Text>
      </View>
      {isBusy ? null : (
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
      )}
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
