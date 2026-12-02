import { Linking, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { FormButton } from "@/compliance/form-button";
import { cameraColors, fontFamily, fontSize, spacing } from "@/theme/tokens";

const DENIED_TEXT =
  "Without the camera you can't complete the delivery. Allow the camera for TruckConnect in your phone settings, then come back.";

// Antes del permiso: para qué se usa la cámara. El sistema lo pide después
// de "Continue" (stack profile: permiso en contexto).
export function CameraExplanation({
  onContinue,
}: {
  onContinue: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.title}>
        Camera access
      </Text>
      <Text style={styles.text}>
        TruckConnect needs the camera to photograph the delivered cargo. Your
        phone will ask you to allow it next.
      </Text>
      <FormButton label="Continue" variant="primary" onPress={onContinue} />
    </View>
  );
}

// Con la cámara negada no hay entrega posible: se dice y se lleva a los
// ajustes, en vez de dejar una pantalla negra.
export function CameraDenied(): React.JSX.Element {
  return (
    <View style={styles.box}>
      <Text accessibilityRole="header" style={styles.title}>
        Camera is turned off
      </Text>
      <Text accessibilityLiveRegion="polite" style={styles.text}>
        {DENIED_TEXT}
      </Text>
      <FormButton
        label="Open settings"
        variant="primary"
        onPress={() => void Linking.openSettings()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    justifyContent: "center",
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: cameraColors.background,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: cameraColors.text,
  },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.lead,
    color: cameraColors.textMuted,
  },
});
