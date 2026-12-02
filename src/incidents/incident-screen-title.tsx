import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { colors, fontFamily, fontSize, spacing } from "@/theme/tokens";

// La pantalla mínima de una ruta de incidentes: solo su título, hasta que cada
// historia dibuje la suya.
export function IncidentScreenTitle({
  title,
}: {
  title: string;
}): React.JSX.Element {
  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
  title: {
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
  },
});
