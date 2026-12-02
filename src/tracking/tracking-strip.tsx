import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { colors, fontFamily, fontSize, palette, spacing } from "@/theme/tokens";

const DOT_SIZE = 8;
type TrackingStripProps = { orderNumber: string };

// La franja azul de arriba de la orden activa (mockup 03): el seguimiento
// corre y la oficina ve al camión.
export function TrackingStrip({
  orderNumber,
}: TrackingStripProps): React.JSX.Element {
  return (
    <View style={styles.strip}>
      <View style={styles.dot} />
      <View style={styles.texts}>
        <Text style={styles.title}>TruckConnect tracking</Text>
        <Text style={styles.order}>{`Order ${orderNumber}`}</Text>
      </View>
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
  texts: { flex: 1 },
  title: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.onPrimary,
  },
  order: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.onPrimary,
  },
});
