import { StyleSheet, View } from "react-native";

import { Text } from "@/ui/text";
import { colors, fontFamily, fontSize, spacing } from "@/theme/tokens";

import { cargoParts } from "./cargo-lines";
import { formatWeight } from "./order-card";
import type { Order } from "./types";

const TAIL_LIFT_LABEL = "Tail-lift";
const TAIL_LIFT_SPOKEN = "tail-lift required";
const SEPARATOR = " · ";

type CargoSummaryProps = {
  order: Pick<
    Order,
    | "cargoLines"
    | "totalPallets"
    | "totalSpaces"
    | "totalWeightKg"
    | "requiresTailLift"
  >;
};

// Lo esencial de la carga, siempre a la vista. Sin `numberOfLines`: con la
// fuente grande se parte en dos líneas en lugar de cortarse.
export function CargoSummary({ order }: CargoSummaryProps): React.JSX.Element {
  const cargo = cargoParts(order);
  const weight = formatWeight(order.totalWeightKg);
  const visible = [...cargo, weight];
  const spoken = [...cargo, weight];
  if (order.requiresTailLift) {
    visible.push(TAIL_LIFT_LABEL);
    spoken.push(TAIL_LIFT_SPOKEN);
  }

  return (
    <View
      testID="cargo-summary"
      accessible
      accessibilityLabel={`Cargo: ${spoken.join(", ")}`}
      style={styles.bar}
    >
      <Text style={styles.text}>{visible.join(SEPARATOR)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
});
