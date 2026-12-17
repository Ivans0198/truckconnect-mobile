import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { loadingLabel } from "@/ui/states/messages";
import { Text } from "@/ui/text";

import { colors, fontFamily, fontSize, radius, spacing } from "@/theme/tokens";
import { LoadError } from "@/ui/states/load-error";
import { Skeleton } from "@/ui/states/skeleton";
import { combineSections, viewStateOf } from "@/ui/states/view-state";

import { AcceptanceBanner } from "./acceptance-banner";
import { DayNotClosedNotice, isDayNotClosed } from "./day-not-closed";
import { FatigueActionBar } from "./fatigue-action-bar";
import { FatigueStats } from "./fatigue-stats";
import { HoursRing } from "./hours-ring";
import {
  useFatigueStatus,
  useTodayFatigueEvents,
  useWeekSummary,
} from "./queries";
import { nextBreakFor } from "./next-break";
import { useOrderAcceptance } from "./order-acceptance";
import { TodayEvents } from "./today-events";
import { useNow } from "./use-now";
import { WeekSummary } from "./week-summary";

const RING_SKELETON_BLOCKS = [224, 72] as const;

export function FatigueScreen(): React.JSX.Element {
  const status = useFatigueStatus();
  const week = useWeekSummary();
  const events = useTodayFatigueEvents();
  const now = useNow();
  const acceptance = useOrderAcceptance();
  const [isPulling, setIsPulling] = useState(false);

  const { refetch: refetchStatus } = status;
  const { refetch: refetchWeek } = week;
  const { refetch: refetchEvents } = events;
  const refetchAll = useCallback(
    () => Promise.all([refetchStatus(), refetchWeek(), refetchEvents()]),
    [refetchStatus, refetchWeek, refetchEvents],
  );

  // La primera carga ya la hace la query al montar: solo se vuelve a pedir
  // cuando la pestaña recupera el foco.
  const isFirstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }
      void refetchAll();
    }, [refetchAll]),
  );

  const onRefresh = useCallback(async () => {
    setIsPulling(true);
    try {
      await refetchAll();
    } finally {
      setIsPulling(false);
    }
  }, [refetchAll]);

  const statusView = viewStateOf(status, () => false);
  const eventsView = viewStateOf(events, (list) => list.length === 0);
  const weekView = viewStateOf(week, (summary) => summary.byDay.length === 0);
  const allFailed = combineSections([statusView, eventsView, weekView]);
  const isUnclosed =
    statusView.status === "ready" && isDayNotClosed(statusView.data, now);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Fatigue
        </Text>
        <Text style={styles.subtitle}>Standard Hours · HVNL compliant</Text>
      </View>
      {allFailed ? (
        <View style={styles.content}>
          <LoadError
            subject="your hours"
            failure={allFailed.failure}
            onRetry={() => void refetchAll()}
          />
        </View>
      ) : (
        <ScrollView
          testID="fatigue-scroll"
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={isPulling} onRefresh={onRefresh} />
          }
        >
          <View style={styles.card}>
            {isUnclosed ? (
              <DayNotClosedNotice />
            ) : statusView.status === "ready" ? (
              <>
                <HoursRing
                  state={statusView.data.state}
                  hoursWorked={statusView.data.hoursWorked}
                />
                <FatigueStats
                  hoursRemaining={statusView.data.hoursRemaining}
                  nextBreak={nextBreakFor(statusView.data, now)}
                  weekHours={week.data?.totalHoursWorked}
                />
              </>
            ) : statusView.status === "error" ? (
              <LoadError
                subject="your hours"
                failure={statusView.failure}
                variant="section"
                onRetry={() => void refetchStatus()}
              />
            ) : (
              <Skeleton
                label={loadingLabel("your hours")}
                blocks={RING_SKELETON_BLOCKS}
              />
            )}
          </View>
          <AcceptanceBanner acceptance={acceptance} />
          {statusView.status === "ready" ? (
            <FatigueActionBar
              state={statusView.data.state}
              isDayNotClosed={isUnclosed}
            />
          ) : null}
          <TodayEvents
            view={eventsView}
            status={status.data}
            onRetry={() => void refetchEvents()}
          />
          <WeekSummary view={weekView} onRetry={() => void refetchWeek()} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    gap: spacing.xs,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textAlign: "center",
  },
  content: { gap: spacing.lg, padding: spacing.lg },
  card: {
    gap: spacing.xl,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
});
