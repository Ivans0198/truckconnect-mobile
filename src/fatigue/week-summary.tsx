import { StyleSheet, View } from "react-native";
import { EmptyState } from "@/ui/states/empty-state";
import { LoadError } from "@/ui/states/load-error";
import { loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import type { ViewState } from "@/ui/states/view-state";
import { Text } from "@/ui/text";

import {
  formatHoursMinutes,
  formatWeekday,
  melbourneCalendarDate,
} from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

import { fatigueTone } from "./fatigue-tone";
import type { FatigueTone } from "./fatigue-tone";
import { DAILY_LIMIT_HOURS, WEEKLY_LIMIT_HOURS } from "./types";
import type { WeekSummary as WeekSummaryData } from "./types";

const SUBJECT = "this week";
const EMPTY_MESSAGE = "No hours worked yet this week.";
const FULL_BAR_PERCENT = 100;
const BAR_HEIGHT = 12;
const DAY_NAME_WIDTH = 48;
const HOURS_WIDTH = 80;
const TONE_WIDTH = 64;
const SKELETON_BLOCKS = [24, 24, 24, 24, 24] as const;

// El color solo no basta (design-system): cada tono lleva también su palabra.
const TONE_LABELS: Record<FatigueTone, string> = {
  success: "OK",
  warning: "Watch",
  danger: "High",
};

type WeekSummaryProps = {
  view: ViewState<WeekSummaryData>;
  onRetry: () => void;
};

export function WeekSummary({
  view,
  onRetry,
}: WeekSummaryProps): React.JSX.Element {
  return (
    <View testID="week-summary" style={styles.card}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          This week
        </Text>
        {view.status === "ready" ? (
          <Text style={styles.range}>{rangeLabel(view.data)}</Text>
        ) : null}
      </View>
      {view.status === "ready" ? (
        <WeekBody week={view.data} />
      ) : view.status === "empty" ? (
        <EmptyState message={EMPTY_MESSAGE} />
      ) : view.status === "error" ? (
        <LoadError
          subject={SUBJECT}
          failure={view.failure}
          variant="section"
          onRetry={onRetry}
        />
      ) : (
        <Skeleton label={loadingLabel(SUBJECT)} blocks={SKELETON_BLOCKS} />
      )}
    </View>
  );
}

function rangeLabel({ byDay }: WeekSummaryData): string {
  const first = byDay[0];
  const last = byDay[byDay.length - 1];
  if (!first || !last) return "";
  const from = formatWeekday(first.date);
  const to = formatWeekday(last.date);
  return from === to ? from : `${from} to ${to}`;
}

function WeekBody({ week }: { week: WeekSummaryData }): React.JSX.Element {
  const today = melbourneCalendarDate(new Date());
  return (
    <>
      <View style={styles.list}>
        {week.byDay.map((day) => (
          <DayRow
            key={day.date}
            date={day.date}
            hours={day.hours}
            isToday={day.date === today}
          />
        ))}
      </View>
      <View style={styles.footer}>
        <Text style={styles.totalLabel}>Total worked</Text>
        <View style={styles.totalValue}>
          <Text style={styles.totalHours}>
            {formatHoursMinutes(week.totalHoursWorked)}
          </Text>
          <Text style={styles.totalLimit}>{`/ ${WEEKLY_LIMIT_HOURS}h`}</Text>
        </View>
      </View>
    </>
  );
}

function DayRow({
  date,
  hours,
  isToday,
}: {
  date: string;
  hours: number;
  isToday: boolean;
}): React.JSX.Element {
  const tone = fatigueTone(hours);
  const fraction = Math.min(Math.max(hours / DAILY_LIMIT_HOURS, 0), 1);
  return (
    <View testID="week-day" style={styles.row}>
      <Text style={[styles.dayName, isToday && styles.today]}>
        {formatWeekday(date)}
      </Text>
      <View testID="week-day-bar" style={styles.track}>
        <View
          testID="week-day-fill"
          style={[
            styles.fill,
            {
              width: `${fraction * FULL_BAR_PERCENT}%`,
              backgroundColor: semantic[tone].accent,
            },
          ]}
        />
      </View>
      <Text style={[styles.hours, isToday && styles.today]}>
        {formatHoursMinutes(hours)}
      </Text>
      <Text style={[styles.tone, { color: semantic[tone].text }]}>
        {TONE_LABELS[tone]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  range: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  list: { gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dayName: {
    width: DAY_NAME_WIDTH,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  track: {
    flex: 1,
    height: BAR_HEIGHT,
    overflow: "hidden",
    borderRadius: radius.full,
    backgroundColor: colors.border,
  },
  today: { fontFamily: fontFamily.bold, color: colors.primary },
  fill: { height: "100%", borderRadius: radius.full },
  hours: {
    width: HOURS_WIDTH,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
  },
  tone: {
    width: TONE_WIDTH,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  totalLabel: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  totalValue: { flexDirection: "row", alignItems: "baseline", gap: spacing.xs },
  totalHours: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  totalLimit: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
});
