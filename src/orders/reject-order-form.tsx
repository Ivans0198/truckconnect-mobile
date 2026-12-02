import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { describeActionError } from "./action-error";
import { rejectErrorOf, useRejectOrder } from "./reject-order";
import {
  REJECT_OTHER,
  REJECT_REASON_MAX,
  REJECT_REASONS,
  validateRejectReason,
} from "./reject-reasons";

const OFFLINE_TEXT = "The order was not rejected.";
const OTHER_FIELD_MIN_HEIGHT = 120;
const OPTIONS = [...REJECT_REASONS, REJECT_OTHER];

type RejectOrderFormProps = { orderId: string };

// El modal que pide el motivo (sin mockup: se revisa contra design-system.md).
export function RejectOrderForm({
  orderId,
}: RejectOrderFormProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const reject = useRejectOrder(orderId);
  const [choice, setChoice] = useState<string | null>(null);
  const [otherText, setOtherText] = useState("");

  const check = validateRejectReason({ choice, otherText });
  const failure = rejectErrorOf(reject.error);
  const isOther = choice === REJECT_OTHER;

  const confirm = (): void => {
    if (!check.valid || reject.isPending) return;
    reject.mutate(check.reason, { onSuccess: () => router.dismissTo("/") });
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + spacing.xl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Text accessibilityRole="header" style={styles.title}>
        Reject order
      </Text>
      <Text style={styles.lead}>Why can&apos;t you take it?</Text>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {OPTIONS.map((option) => (
          <ReasonOption
            key={option}
            label={option}
            isSelected={choice === option}
            onPress={() => setChoice(option)}
          />
        ))}
      </View>
      {isOther ? (
        <OtherField value={otherText} onChange={setOtherText} />
      ) : null}
      {failure ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {describeActionError(failure, OFFLINE_TEXT)}
        </Text>
      ) : null}
      <FormButton
        label="Confirm"
        variant="primary"
        isBusy={reject.isPending}
        isDisabled={!check.valid}
        onPress={confirm}
      />
      <FormButton label="Keep order" onPress={() => router.back()} />
    </ScrollView>
  );
}

type ReasonOptionProps = {
  label: string;
  isSelected: boolean;
  onPress: () => void;
};

function ReasonOption({
  label,
  isSelected,
  onPress,
}: ReasonOptionProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected: isSelected, checked: isSelected }}
      aria-checked={isSelected}
      onPress={onPress}
      style={[styles.option, isSelected && styles.optionSelected]}
    >
      <View style={[styles.radio, isSelected && styles.radioSelected]}>
        {isSelected ? <View style={styles.radioDot} /> : null}
      </View>
      <Text style={styles.optionText}>{label}</Text>
    </Pressable>
  );
}

type OtherFieldProps = { value: string; onChange: (text: string) => void };

function OtherField({ value, onChange }: OtherFieldProps): React.JSX.Element {
  const length = value.trim().length;
  const isTooLong = length > REJECT_REASON_MAX;
  return (
    <View style={styles.other}>
      <TextInput
        accessibilityLabel="Your reason"
        multiline
        value={value}
        onChangeText={onChange}
        placeholder="Tell dispatch why"
        placeholderTextColor={colors.textMuted}
        style={styles.field}
      />
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.counter, isTooLong && styles.counterOver]}
      >
        {`${length}/${REJECT_REASON_MAX}`}
      </Text>
    </View>
  );
}

const RADIO_SIZE = 24;
const RADIO_DOT = 12;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  lead: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  options: { gap: spacing.md },
  option: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionSelected: { borderColor: colors.primary },
  optionText: {
    flex: 1,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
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
  radioSelected: { borderColor: colors.primary },
  radioDot: {
    width: RADIO_DOT,
    height: RADIO_DOT,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  other: { gap: spacing.sm },
  field: {
    minHeight: OTHER_FIELD_MIN_HEIGHT,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
    textAlignVertical: "top",
  },
  counter: {
    alignSelf: "flex-end",
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  counterOver: { color: semantic.danger.text },
  error: {
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.danger.background,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
