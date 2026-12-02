import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

import { describeBlockReason } from "./order-acceptance";
import type { OrderAcceptance } from "./order-acceptance";

type AcceptanceBannerProps = {
  acceptance: OrderAcceptance;
};

// Sin aviso dentro de horas ni sin datos: "unknown" no es un bloqueo.
// Se anuncia solo cuando aparece o cambia: el conductor no tocó nada.
export function AcceptanceBanner({
  acceptance,
}: AcceptanceBannerProps): React.JSX.Element | null {
  if (acceptance.kind !== "blocked") return null;
  return (
    <View
      testID="acceptance-banner"
      accessibilityLiveRegion="polite"
      style={styles.box}
    >
      <Text style={styles.title}>You can&apos;t accept new orders</Text>
      {acceptance.reasons.map((reason) => {
        const text = describeBlockReason(reason);
        return (
          <Text key={text} style={styles.reason}>
            {text}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderLeftWidth: spacing.xs,
    borderLeftColor: semantic.danger.accent,
    backgroundColor: semantic.danger.background,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: semantic.danger.text,
  },
  reason: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
