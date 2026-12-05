import { StyleSheet, View } from "react-native";

import { Text } from "@/ui/text";
import { colors, fontFamily, fontSize, spacing } from "@/theme/tokens";

import { formatPallets, formatWeight } from "./order-card";
import type { Order } from "./types";

const TAIL_LIFT_LABEL = "Tail-lift";
const SEPARATOR = " · ";

type CargoSummaryProps = {
  order: Pick<Order, "totalPallets" | "totalWeightKg" | "requiresTailLift">;
};

// Lo esencial de la carga, siempre a la vista. Sin `numberOfLines`: con la
// fuente grande se parte en dos líneas en lugar de cortarse.
export function CargoSummary({ order }: CargoSummaryProps): React.JSX.Element {
  const parts = [
    formatPallets(order.totalPallets),
    formatWeight(order.totalWeightKg),
  ];
  if (order.requiresTailLift) parts.push(TAIL_LIFT_LABEL);

  return (
    <View
      testID="cargo-summary"
      accessible
      accessibilityLabel={`Cargo: ${parts.join(", ").toLowerCase()}${
        order.requiresTailLift ? " required" : ""
      }`}
      style={styles.bar}
    >
      <Text style={styles.text}>{parts.join(SEPARATOR)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
  },
  text: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
});
