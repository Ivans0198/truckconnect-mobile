import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

const BACK_ARROW_PATH = "M15 19l-7-7 7-7";
const ICON_SIZE = 28;
const ICON_STROKE = 2;

export function goBack(): void {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

type OrderHeaderProps = { kicker: string; orderNumber: string };

// El encabezado de las pantallas de una orden: volver, el tipo de pantalla y
// el número. La segunda caja vacía centra el título.
export function OrderHeader({
  kicker,
  orderNumber,
}: OrderHeaderProps): React.JSX.Element {
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={goBack}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}
      >
        <Svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 24 24"
          fill="none"
        >
          <Path
            d={BACK_ARROW_PATH}
            stroke={colors.text}
            strokeWidth={ICON_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Pressable>
      <View style={styles.titles}>
        <Text style={styles.kicker}>{kicker}</Text>
        <Text style={styles.number}>{orderNumber}</Text>
      </View>
      <View style={styles.back} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  back: {
    width: TOUCH_TARGET_MIN,
    height: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
  },
  pressed: { opacity: 0.6 },
  titles: { alignItems: "center" },
  kicker: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  number: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.text,
  },
});
