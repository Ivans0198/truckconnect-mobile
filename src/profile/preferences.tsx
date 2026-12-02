import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import { useBackgroundPermission } from "@/tracking/use-background-permission";
import {
  colors,
  fontFamily,
  fontSize,
  palette,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

const CHEVRON_PATH = "M9 5l7 7-7 7";
const ICON_SIZE = 20;

// Solo muestra el permiso de ubicación en segundo plano; cambiarlo se hace en
// los ajustes del teléfono, a los que lleva la fila (FR-032).
export function Preferences(): React.JSX.Element {
  const permission = useBackgroundPermission();
  // Mientras se lee no se dice nada: un "Off" falso asustaría al conductor.
  const value =
    permission === null ? "" : permission === "granted" ? "On" : "Off";
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          value === "" ? "Background location" : `Background location, ${value}`
        }
        accessibilityHint="Opens the app settings"
        onPress={() => void Linking.openSettings()}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={styles.label}>Background location</Text>
        <Text style={styles.value}>{value}</Text>
        <Svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 24 24"
          fill="none"
        >
          <Path
            d={CHEVRON_PATH}
            stroke={palette.slate400}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  pressed: { backgroundColor: palette.slate100 },
  label: {
    flex: 1,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  value: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
});
