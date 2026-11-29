import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";

import { goBack } from "./order-header";
import { useOrder } from "./queries";
import { colors, fontFamily, fontSize, spacing } from "@/theme/tokens";

// El POD real llega con E3; hasta entonces la ruta existe para que "Complete
// delivery" tenga a dónde ir (FR-017).
export function PodPlaceholder({
  orderId,
}: {
  orderId: string;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const order = useOrder(orderId);
  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.xl }]}>
      <Text accessibilityRole="header" style={styles.title}>
        Proof of delivery
      </Text>
      {order.data ? (
        <Text style={styles.number}>{order.data.orderNumber}</Text>
      ) : null}
      <Text style={styles.text}>
        Proof of delivery will be available in an upcoming version.
      </Text>
      <FormButton label="Back to the order" onPress={goBack} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  number: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
});
