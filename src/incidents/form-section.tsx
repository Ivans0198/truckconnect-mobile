import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import {
  colors,
  fontFamily,
  fontSize,
  semantic,
  spacing,
} from "@/theme/tokens";

type FormSectionProps = {
  label: string;
  error?: string | null;
  children: React.ReactNode;
};

// Un campo del formulario: su rótulo, su control y el error de al lado.
export function FormSection({
  label,
  error = null,
  children,
}: FormSectionProps): React.JSX.Element {
  return (
    <View style={styles.section}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  label: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  error: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
