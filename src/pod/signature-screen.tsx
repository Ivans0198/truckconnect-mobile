import { StyleSheet, Text, View } from "react-native";

import { colors, fontFamily, fontSize, spacing } from "@/theme/tokens";

import { PodStepFrame } from "./pod-step-frame";

// Pantalla mínima del paso: el contenido real llega con su historia.
export function PodSignatureScreen({
  orderId,
}: {
  orderId: string;
}): React.JSX.Element {
  return (
    <PodStepFrame orderId={orderId} step="signature">
      <View style={styles.body}>
        <Text style={styles.text}>Get the signature of the receiver.</Text>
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
