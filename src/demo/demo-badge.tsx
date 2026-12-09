import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  fontFamily,
  fontSize,
  radius,
  spacing,
  semantic,
} from "@/theme/tokens";
import { Text } from "@/ui/text";

import { isDemo } from "./is-demo";

// Marca fija del build demo: se monta una sola vez en el layout raíz, por
// encima del Stack. pointerEvents="none" para no bloquear lo que hay debajo.
export function DemoBadge(): React.JSX.Element | null {
  return isDemo ? <Badge /> : null;
}

function Badge(): React.JSX.Element {
  const insets = useSafeAreaInsets();

  return (
    <View
      testID="demo-badge"
      pointerEvents="none"
      accessible
      accessibilityLabel="Demo build, test data"
      style={[styles.badge, { top: insets.top }]}
    >
      <Text style={styles.text}>DEMO</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Una pestaña pegada a la esquina de arriba a la derecha, bajo la barra de
  // estado. Sin relleno vertical: con la letra de 16px sigue más baja que el
  // botón de notificaciones de Home, que empieza unos 22px más abajo.
  badge: {
    position: "absolute",
    right: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: 0,
    borderBottomLeftRadius: radius.lg,
    backgroundColor: semantic.warning.backgroundSoft,
    borderLeftWidth: 1,
    borderBottomWidth: 1,
    borderColor: semantic.warning.accent,
  },
  text: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    lineHeight: 20,
    letterSpacing: 1,
    color: semantic.warning.text,
  },
});
