import { StyleSheet, View } from "react-native";

import { useCurrentAccount } from "@/auth/use-current-account";
import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";
import { Text } from "@/ui/text";

export const SKIP_LOCATION_CHECK_MESSAGE = "Test mode: location check is off";

// El interruptor de pruebas que el admin prende por conductor. Una cuenta
// guardada por una versión anterior no trae el campo: cuenta como apagado.
export function useSkipLocationCheck(): boolean {
  return useCurrentAccount().data?.skipLocationCheck === true;
}

// Discreto: solo avisa que el chequeo de llegada está apagado.
export function SkipLocationCheckNotice(): React.JSX.Element {
  return (
    <View testID="skip-location-check-notice" style={styles.notice}>
      <Text style={styles.text}>{SKIP_LOCATION_CHECK_MESSAGE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: semantic.warning.background,
  },
  text: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.caption,
    color: semantic.warning.text,
  },
});
