import { StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/ui/text";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { FormSection } from "./form-section";

const MULTILINE_MIN_HEIGHT = 140;

// Cuánto le queda al conductor; pasado el máximo, cuánto se pasó.
export function counterTextOf(length: number, max: number): string {
  const left = max - length;
  return left >= 0 ? `${left} characters left` : `${-left} characters over`;
}

type TextFieldProps = {
  label: string;
  testID: string;
  value: string;
  onChangeText: (value: string) => void;
  max: number;
  error: string | null;
  placeholder?: string;
  isMultiline?: boolean;
};

export function TextField({
  label,
  testID,
  value,
  onChangeText,
  max,
  error,
  placeholder,
  isMultiline = false,
}: TextFieldProps): React.JSX.Element {
  const isOver = value.length > max;
  return (
    <FormSection label={label} error={error}>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline={isMultiline}
        textAlignVertical={isMultiline ? "top" : "center"}
        style={[
          styles.input,
          isMultiline && styles.multiline,
          error !== null && styles.invalid,
        ]}
      />
      <View>
        <Text
          accessibilityLabel={`${label}: ${counterTextOf(value.length, max)}`}
          style={[styles.counter, isOver && styles.counterOver]}
        >
          {counterTextOf(value.length, max)}
        </Text>
      </View>
    </FormSection>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: TOUCH_TARGET_MIN,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  multiline: { minHeight: MULTILINE_MIN_HEIGHT },
  invalid: { borderColor: semantic.danger.text },
  counter: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  counterOver: { fontFamily: fontFamily.semibold, color: semantic.danger.text },
});
