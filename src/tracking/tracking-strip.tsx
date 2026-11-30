import { StyleSheet, Text, View } from "react-native";

import { colors, fontFamily, palette, spacing } from "@/theme/tokens";

const DOT_SIZE = 8;
// text-xs del mockup 03: a 16 px el título no cabe junto al número de orden.
const STRIP_FONT_SIZE = 12;

type TrackingStripProps = { orderNumber: string };

// La franja azul de arriba de la orden activa (mockup 03): el seguimiento
// corre y la oficina ve al camión.
export function TrackingStrip({
  orderNumber,
}: TrackingStripProps): React.JSX.Element {
  return (
    <View style={styles.strip}>
      <View style={styles.dot} />
      <Text numberOfLines={1} style={styles.title}>
        TruckConnect tracking
      </Text>
      <Text style={styles.order}>{`Order ${orderNumber}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    backgroundColor: colors.primary,
  },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: DOT_SIZE / 2,
    backgroundColor: palette.blue200,
  },
  title: {
    flex: 1,
    fontFamily: fontFamily.semibold,
    fontSize: STRIP_FONT_SIZE,
    color: colors.onPrimary,
  },
  order: {
    fontFamily: fontFamily.regular,
    fontSize: STRIP_FONT_SIZE,
    color: colors.onPrimary,
  },
});
