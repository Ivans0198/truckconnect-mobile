import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

import type { LocationCheck } from "./location-check";

const KM_DECIMALS = 1;

type LocationRowProps = { check: LocationCheck; address: string };

// Solo informa (FR-015): dice el estado con texto y con color, y nunca
// bloquea la entrega. Sin posición no hay fila.
export function LocationRow({
  check,
  address,
}: LocationRowProps): React.JSX.Element | null {
  if (check.kind === "unknown") return null;
  const isNear = check.kind === "near";
  const tone = isNear ? semantic.success : semantic.warning;
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: tone.background, borderColor: tone.accent },
      ]}
    >
      <Text style={[styles.title, { color: tone.text }]}>
        {isNear ? "Location verified" : "Check the location"}
      </Text>
      {isNear ? <Text style={styles.text}>{address}</Text> : null}
      <Text style={[styles.detail, { color: tone.text }]}>
        {isNear
          ? `Within ${Math.round(check.meters)} m`
          : `${check.km.toFixed(KM_DECIMALS)} km from the delivery address`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  title: { fontFamily: fontFamily.bold, fontSize: fontSize.body },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.success.text,
  },
  detail: { fontFamily: fontFamily.semibold, fontSize: fontSize.body },
});
