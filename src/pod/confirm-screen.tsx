import { StyleSheet, Text, View } from "react-native";

import { colors, fontFamily, fontSize, spacing } from "@/theme/tokens";

import { PodStepFrame } from "./pod-step-frame";

// Pantalla mínima del paso: el contenido real llega con su historia.
export function PodConfirmScreen({
  orderId,
}: {
  orderId: string;
}): React.JSX.Element {
  return (
    <PodStepFrame orderId={orderId} step="confirm">
      <View style={styles.body}>
        <Text style={styles.text}>Review and confirm the delivery.</Text>
      </View>
    </PodStepFrame>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, padding: spacing.xl },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
  },
});
