import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { FormButton } from "@/compliance/form-button";
import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

type LocationRationaleProps = { onContinue: () => void };

// Explica el permiso antes de que el sistema lo pida (stack profile). Sin
// "Not now": negar el aviso del sistema ya es la salida, y aceptar la orden
// sigue igual.
export function LocationRationale({
  onContinue,
}: LocationRationaleProps): React.JSX.Element {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>
        TruckConnect needs your location while you drive an order, so dispatch
        can see where you are, even with the app in the background. Your phone
        will ask you to allow it next.
      </Text>
      <FormButton label="Continue" variant="primary" onPress={onContinue} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.info.background,
  },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.info.text,
  },
});
