import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { isDayNotClosed } from "@/fatigue/day-not-closed";
import { fatigueTone, type FatigueTone } from "@/fatigue/fatigue-tone";
import { nextBreakFor, type NextBreak } from "@/fatigue/next-break";
import { useFatigueStatus } from "@/fatigue/queries";
import { DAILY_LIMIT_HOURS, type FatigueStatus } from "@/fatigue/types";
import { useNow } from "@/fatigue/use-now";
import { formatCountdown, formatHoursMinutes } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";
import { LoadError } from "@/ui/states/load-error";
import { loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import { viewStateOf } from "@/ui/states/view-state";

const HOURS_SUBJECT = "your hours";
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const PERCENT = 100;
const BAR_HEIGHT = 8;
const SKELETON_BLOCKS = [96];

// El semáforo va también en palabras: el color solo no alcanza.
const TONE_TEXT: Record<FatigueTone, string> = {
  success: "Within your daily hours",
  warning: "Approaching the daily limit",
  danger: "Near the daily limit",
};

function nextBreakText(nextBreak: NextBreak): string {
  switch (nextBreak.kind) {
    case "in":
      return `${formatHoursMinutes(
        Math.ceil(nextBreak.ms / MS_PER_MINUTE) / MINUTES_PER_HOUR,
      )} to next break`;
    case "due":
      return "Break due now";
    case "none":
      return "No break due";
  }
}

function lastBreakText(status: FatigueStatus, now: Date): string {
  if (status.lastBreakEndAt === null) return "No break yet";
  const minutes = Math.max(
    0,
    (now.getTime() - new Date(status.lastBreakEndAt).getTime()) / MS_PER_MINUTE,
  );
  return `${formatCountdown(minutes)} ago`;
}

// El estado de fatiga de E4 en la orden activa: solo se muestra lo que el back
// calcula, sin cuentas nuevas.
export function TripFatigue(): React.JSX.Element {
  const query = useFatigueStatus();
  const state = viewStateOf(query, () => false);
  const now = useNow();
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>
        Fatigue status
      </Text>
      {state.status === "ready" ? (
        <FatigueSummary status={state.data} now={now} />
      ) : state.status === "error" ? (
        <LoadError
          subject={HOURS_SUBJECT}
          failure={state.failure}
          variant="section"
          onRetry={() => void query.refetch({ cancelRefetch: false })}
        />
      ) : (
        <Skeleton
          label={loadingLabel(HOURS_SUBJECT)}
          blocks={SKELETON_BLOCKS}
        />
      )}
    </View>
  );
}

function FatigueSummary({
  status,
  now,
}: {
  status: FatigueStatus;
  now: Date;
}): React.JSX.Element {
  if (isDayNotClosed(status, now)) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.summary}>
        <Text style={styles.unclosedTitle}>Day not closed</Text>
        <Text style={styles.muted}>
          Your day started more than 24 hours ago and was never ended. End your
          day in Fatigue to see your hours again.
        </Text>
      </View>
    );
  }
  const tone = fatigueTone(status.hoursWorked);
  const share = Math.min(status.hoursWorked / DAILY_LIMIT_HOURS, 1) * PERCENT;
  return (
    <View style={styles.summary}>
      <View style={styles.row}>
        <Text style={[styles.hours, { color: semantic[tone].text }]}>
          {`${formatHoursMinutes(status.hoursWorked)} of ${DAILY_LIMIT_HOURS}h`}
        </Text>
        <View style={styles.lastBreak}>
          <Text style={styles.muted}>Last break</Text>
          <Text style={styles.value}>{lastBreakText(status, now)}</Text>
        </View>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${share}%`, backgroundColor: semantic[tone].accent },
          ]}
        />
      </View>
      <Text style={styles.muted}>{TONE_TEXT[tone]}</Text>
      <Text style={styles.value}>
        {nextBreakText(nextBreakFor(status, now))}
      </Text>
    </View>
  );
}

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
  summary: { gap: spacing.sm },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  hours: { fontFamily: fontFamily.bold, fontSize: fontSize.lead },
  unclosedTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: semantic.warning.text,
  },
  lastBreak: { alignItems: "flex-end" },
  muted: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  value: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  track: {
    height: BAR_HEIGHT,
    overflow: "hidden",
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  fill: { height: BAR_HEIGHT, borderRadius: radius.full },
});
