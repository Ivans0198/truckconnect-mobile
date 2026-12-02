import { Fragment } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import {
  cameraColors,
  colors,
  fontFamily,
  fontSize,
  palette,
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

export type PodTone = "light" | "dark";

type StepState = "done" | "current" | "todo";

const STATE_TEXT: Record<StepState, string> = {
  done: "done",
  current: "current step",
  todo: "to do",
};

const CIRCLE_SIZE = 32;
const CONNECTOR_HEIGHT = 3;
const CHECK_PATH = "M5 12.5l4.5 4.5L19 7.5";
const CHECK_SIZE = 18;
const CHECK_STROKE = 3;

function stateOf(index: number, currentIndex: number): StepState {
  if (index < currentIndex) return "done";
  return index === currentIndex ? "current" : "todo";
}

function Circle({
  state,
  number,
  tone,
}: {
  state: StepState;
  number: number;
  tone: PodTone;
}): React.JSX.Element {
  return (
    <View
      style={[
        styles.circle,
        tone === "dark" && styles.circleIdleDark,
        state === "done" && styles.circleDone,
        state === "current" && styles.circleCurrent,
      ]}
    >
      {state === "done" ? (
        <Svg
          width={CHECK_SIZE}
          height={CHECK_SIZE}
          viewBox="0 0 24 24"
          fill="none"
        >
          <Path
            d={CHECK_PATH}
            stroke={colors.onPrimary}
            strokeWidth={CHECK_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      ) : (
        <Text
          style={[
            styles.number,
            tone === "dark" && styles.numberDark,
            state === "current" && styles.numberCurrent,
          ]}
        >
          {number}
        </Text>
      )}
    </View>
  );
}

// Círculos numerados unidos por conectores, como en los mockups. Los pasos
// hechos llevan un check y "✓" en su etiqueta: el estado nunca depende solo
// del color. No son botones: no se tocan.
export function StepIndicator({
  step,
  tone = "light",
}: {
  step: PodStep;
  tone?: PodTone;
}): React.JSX.Element {
  const currentIndex = POD_STEPS.indexOf(step);
  return (
    <View style={styles.row}>
      {POD_STEPS.map((name, index) => {
        const state = stateOf(index, currentIndex);
        return (
          <Fragment key={name}>
            {index > 0 ? (
              <View
                style={[
                  styles.connector,
                  tone === "dark" && styles.connectorIdleDark,
                  index <= currentIndex && styles.connectorDone,
                ]}
              />
            ) : null}
            <View
              accessible
              accessibilityLabel={`${STEP_LABELS[name]}, ${STATE_TEXT[state]}`}
              style={[
                styles.step,
                index === 0 && styles.first,
                index === POD_STEPS.length - 1 && styles.last,
              ]}
            >
              <Circle state={state} number={index + 1} tone={tone} />
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  tone === "dark" && styles.labelDark,
                  state === "done" && styles.labelDone,
                  state === "current" && styles.labelCurrent,
                  tone === "dark" && state === "done" && styles.labelDoneDark,
                  tone === "dark" &&
                    state === "current" &&
                    styles.labelCurrentDark,
                ]}
              >
                {state === "done"
                  ? `${STEP_LABELS[name]} ✓`
                  : STEP_LABELS[name]}
              </Text>
            </View>
          </Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start" },
  // El conector se alinea con el centro de los círculos.
  connector: {
    flex: 1,
    height: CONNECTOR_HEIGHT,
    marginTop: (CIRCLE_SIZE - CONNECTOR_HEIGHT) / 2,
    marginHorizontal: spacing.xs,
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  connectorIdleDark: { backgroundColor: cameraColors.idle },
  connectorDone: { backgroundColor: semantic.success.accent },
  step: { alignItems: "center", gap: spacing.xs },
  // Primero y último pegados a su borde, como en los mockups: así los círculos
  // no se corren cuando una etiqueta gana su "✓".
  first: { alignItems: "flex-start" },
  last: { alignItems: "flex-end" },
  circle: {
    width: CIRCLE_SIZE,
    height: CIRCLE_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  circleIdleDark: { backgroundColor: cameraColors.idle },
  circleDone: { backgroundColor: semantic.success.accent },
  circleCurrent: { backgroundColor: semantic.info.accent },
  number: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: palette.slate600,
  },
  numberDark: { color: cameraColors.idleText },
  numberCurrent: { color: colors.onPrimary },
  label: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  labelDark: { color: cameraColors.idleText },
  labelDone: { color: semantic.success.text },
  labelCurrent: {
    fontFamily: fontFamily.bold,
    color: semantic.info.text,
  },
  labelDoneDark: { color: cameraColors.doneText },
  labelCurrentDark: { color: cameraColors.currentText },
});
