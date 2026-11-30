import { StyleSheet, Text, View } from "react-native";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

import { POD_STEPS } from "./constants";
import type { PodStep } from "./types";

const STEP_LABELS: Record<PodStep, string> = {
  photo: "Photo",
  signature: "Signature",
  confirm: "Confirm",
};

type StepState = "done" | "current" | "todo";

const STATE_TEXT: Record<StepState, string> = {
  done: "done",
  current: "current step",
  todo: "to do",
};

function stateOf(index: number, currentIndex: number): StepState {
  if (index < currentIndex) return "done";
  return index === currentIndex ? "current" : "todo";
}

// Photo, Signature, Confirm. Los hechos dicen "Done" con texto y el actual va
// en negrita: el estado nunca depende solo del color.
export function StepIndicator({ step }: { step: PodStep }): React.JSX.Element {
  const currentIndex = POD_STEPS.indexOf(step);
  return (
    <View style={styles.row}>
      {POD_STEPS.map((name, index) => {
        const state = stateOf(index, currentIndex);
        return (
          <View
            key={name}
            accessible
            accessibilityLabel={`${STEP_LABELS[name]}, ${STATE_TEXT[state]}`}
            accessibilityState={{ selected: state === "current" }}
            style={[
              styles.step,
              state === "done" && styles.done,
              state === "current" && styles.current,
            ]}
          >
            <Text style={[styles.label, state === "current" && styles.bold]}>
              {STEP_LABELS[name]}
            </Text>
            {state === "done" ? (
              <Text style={styles.doneText}>✓ Done</Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.sm },
  step: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  done: {
    borderColor: semantic.success.accent,
    backgroundColor: semantic.success.background,
  },
  current: {
    borderColor: semantic.info.accent,
    backgroundColor: semantic.info.background,
  },
  label: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.text,
  },
  bold: { fontFamily: fontFamily.bold },
  doneText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.success.text,
  },
});
