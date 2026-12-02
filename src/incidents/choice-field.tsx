import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

const RADIO_SIZE = 24;
const RADIO_DOT_SIZE = 12;

export type Choice = {
  id: string;
  label: string;
  // Una línea de apoyo bajo el nombre (la ruta de una orden).
  detail?: string;
};

type ChoiceFieldProps = {
  label: string;
  testID: string;
  // Lo que se ve cuando la lista está cerrada.
  valueText: string;
  choices: readonly Choice[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

// Un selector que se abre en una lista de opciones de al menos 60, con el
// patrón de `TypePicker` de compliance. La lista se cierra al elegir.
export function ChoiceField({
  label,
  testID,
  valueText,
  choices,
  selectedId,
  onSelect,
}: ChoiceFieldProps): React.JSX.Element {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <View style={styles.field}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityValue={{ text: valueText }}
        accessibilityState={{ expanded: isOpen }}
        onPress={() => setIsOpen((open) => !open)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Text numberOfLines={1} style={styles.value}>
          {valueText}
        </Text>
        <Text accessibilityElementsHidden style={styles.caret}>
          {isOpen ? "▲" : "▼"}
        </Text>
      </Pressable>
      {isOpen
        ? choices.map((choice) => {
            const isSelected = choice.id === selectedId;
            return (
              <Pressable
                key={choice.id}
                role="radio"
                accessibilityLabel={
                  choice.detail === undefined
                    ? choice.label
                    : `${choice.label}: ${choice.detail}`
                }
                aria-checked={isSelected}
                onPress={() => {
                  onSelect(choice.id);
                  setIsOpen(false);
                }}
                style={[styles.option, isSelected && styles.selected]}
              >
                <View
                  style={[styles.radio, isSelected && styles.radioSelected]}
                >
                  {isSelected ? <View style={styles.radioDot} /> : null}
                </View>
                <View style={styles.names}>
                  <Text style={styles.name}>{choice.label}</Text>
                  {choice.detail === undefined ? null : (
                    <Text style={styles.detail}>{choice.detail}</Text>
                  )}
                </View>
              </Pressable>
            );
          })
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  trigger: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.85 },
  value: {
    flexShrink: 1,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  caret: {
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  option: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: semantic.info.accent,
    backgroundColor: semantic.info.background,
  },
  radio: {
    width: RADIO_SIZE,
    height: RADIO_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    borderWidth: 2,
    borderColor: colors.textMuted,
  },
  radioSelected: { borderColor: semantic.info.accent },
  radioDot: {
    width: RADIO_DOT_SIZE,
    height: RADIO_DOT_SIZE,
    borderRadius: radius.full,
    backgroundColor: semantic.info.accent,
  },
  names: { flexShrink: 1 },
  name: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  detail: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
});
