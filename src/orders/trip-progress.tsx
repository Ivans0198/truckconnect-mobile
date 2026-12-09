import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import { formatMelbourneTime } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

import type { PendingStep } from "@/offline/pending";

import { TRIP_STEPS } from "./lifecycle";
import { PENDING_SYNC_LABEL } from "@/ui/states/pending-sync-badge";
import type { OrderEvent, OrderStatus } from "./types";

type ProgressStep = { status: OrderStatus | "COMPLETE"; label: string };

// "Today's progress" cuenta la historia del viaje: sus nombres no repiten los
// de la tarjeta de estado, que dice dónde está la orden ahora.
const PROGRESS_STEPS: readonly ProgressStep[] = [
  { status: "ACCEPTED", label: "Accepted order" },
  { status: "EN_ROUTE_PICKUP", label: "Left for pickup" },
  { status: "AT_PICKUP", label: "Reached pickup" },
  { status: "LOADING", label: "Loading cargo" },
  { status: "IN_TRANSIT", label: "Left for delivery" },
  { status: "AT_DELIVERY", label: "Reached delivery" },
  { status: "COMPLETE", label: "Complete delivery" },
];

const TITLE = "Today's progress";
const PROGRESS_ORDER: readonly OrderStatus[] = ["ACCEPTED", ...TRIP_STEPS];

type StepState = "done" | "current" | "todo";

type TripProgressProps = {
  status: OrderStatus;
  events: readonly OrderEvent[];
  acceptedAt: string | null;
  // Los pasos que el teléfono guardó y el back todavía no tiene: su hora es la
  // del toque (FR-023a). Al sincronizar, manda la del evento del back.
  pendingSteps?: readonly PendingStep[];
};

type StepTime = { text: string; isPending: boolean };

// La hora más reciente en que la orden pasó a `status`, o null si no hay evento.
function timeOf(
  status: ProgressStep["status"],
  events: readonly OrderEvent[],
  acceptedAt: string | null,
  pendingSteps: readonly PendingStep[],
): StepTime | null {
  const tapped = pendingSteps.find((step) => step.status === status);
  if (tapped !== undefined) {
    return { text: formatMelbourneTime(tapped.tappedAt), isPending: true };
  }
  const reached = events
    .filter((event) => event.toStatus === status)
    .map((event) => event.createdAt)
    .sort()
    .at(-1);
  if (reached !== undefined) {
    return { text: formatMelbourneTime(reached), isPending: false };
  }
  if (status === "ACCEPTED" && acceptedAt !== null) {
    return { text: formatMelbourneTime(acceptedAt), isPending: false };
  }
  return null;
}

function stateOf(step: ProgressStep, current: OrderStatus): StepState {
  if (step.status === "COMPLETE") return "todo";
  const stepIndex = PROGRESS_ORDER.indexOf(step.status);
  const currentIndex = PROGRESS_ORDER.indexOf(current);
  if (stepIndex < currentIndex) return "done";
  return stepIndex === currentIndex ? "current" : "todo";
}

// El estado va también en el nombre accesible: no solo en el color del punto.
function spokenLabel(
  label: string,
  state: StepState,
  time: StepTime | null,
): string {
  const pending = time?.isPending ? `, ${PENDING_SYNC_LABEL}` : "";
  switch (state) {
    case "done":
      return time === null
        ? `${label}, done`
        : `${label}, done at ${time.text}${pending}`;
    case "current":
      return time === null
        ? `${label}, current step`
        : `${label}, current step, since ${time.text}${pending}`;
    case "todo":
      return `${label}, to do`;
  }
}

export function TripProgress({
  status,
  events,
  acceptedAt,
  pendingSteps = [],
}: TripProgressProps): React.JSX.Element {
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        {TITLE}
      </Text>
      {PROGRESS_STEPS.map((step) => {
        const state = stateOf(step, status);
        const time =
          state === "todo"
            ? null
            : timeOf(step.status, events, acceptedAt, pendingSteps);
        return (
          <View
            key={step.status}
            accessible
            accessibilityLabel={spokenLabel(step.label, state, time)}
            style={styles.row}
          >
            <View style={[styles.dot, DOT_STYLE[state]]}>
              {state === "done" && <CheckIcon />}
              {state === "current" && <View style={styles.innerDot} />}
            </View>
            <View style={styles.texts}>
              <Text style={[styles.label, LABEL_STYLE[state]]}>
                {step.label}
              </Text>
              {time !== null && <Text style={styles.time}>{time.text}</Text>}
              {time?.isPending ? (
                <Text style={styles.pending}>{PENDING_SYNC_LABEL}</Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// El estado se ve en la forma, no solo en el color: palomita, punto y vacío.
function CheckIcon(): React.JSX.Element {
  return (
    <Svg width={CHECK_SIZE} height={CHECK_SIZE} viewBox="0 0 24 24" fill="none">
      <Path
        d={CHECK_PATH}
        stroke={colors.onPrimary}
        strokeWidth={CHECK_STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const CHECK_PATH = "M5 13l4 4L19 7";
const CHECK_SIZE = 16;
const CHECK_STROKE = 3;
const INNER_DOT_SIZE = 10;
const DOT_SIZE = 28;
const DOT_BORDER = 4;

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: radius.full,
    borderWidth: DOT_BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  innerDot: {
    width: INNER_DOT_SIZE,
    height: INNER_DOT_SIZE,
    borderRadius: radius.full,
    backgroundColor: colors.onPrimary,
  },
  texts: { flex: 1 },
  label: { fontFamily: fontFamily.medium, fontSize: fontSize.body },
  time: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  pending: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
});

const DOT_STYLE = StyleSheet.create({
  done: {
    backgroundColor: semantic.success.accent,
    borderColor: semantic.success.accent,
  },
  current: {
    backgroundColor: semantic.info.accent,
    borderColor: colors.primaryTint,
  },
  todo: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 2,
  },
});

const LABEL_STYLE = StyleSheet.create({
  done: { color: colors.text },
  current: { fontFamily: fontFamily.bold, color: colors.primary },
  todo: { color: colors.textMuted },
});
