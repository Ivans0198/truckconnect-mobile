import { Linking, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { FormButton } from "@/compliance/form-button";
import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

// El permiso de ubicación está negado: la orden sigue, pero la oficina no ve
// al camión. El botón lleva a los ajustes del teléfono, donde se da.
export function LocationNotice(): React.JSX.Element {
  return (
    <View style={styles.box}>
      <Text accessibilityRole="alert" style={styles.title}>
        {"Location isn't being shared"}
      </Text>
      <Text style={styles.text}>
        {
          "Dispatch can't see where you are. Allow location all the time in your phone settings."
        }
      </Text>
      <FormButton
        label="Open settings"
        onPress={() => void Linking.openSettings()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.warning.background,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
});
