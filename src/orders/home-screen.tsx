import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "@/ui/text";

import { useCurrentAccount } from "@/auth/use-current-account";
import { ComplianceBanner } from "@/compliance/compliance-banner";
import { useFatigueStatus } from "@/fatigue/queries";
import { formatMelbourneLongDate } from "@/format/time";
import { HomeHeader } from "@/home/home-header";
import { IncidentNotices } from "@/incidents/incident-notice";
import { ReportIncidentButton } from "@/incidents/report-incident-button";
import { usePendingActions } from "@/offline/queue-store";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { DayCard } from "./day-card";
import { OrderCard } from "./order-card";
import { useInProgressOrders, useTodayOrders } from "./queries";
import { buildTodayList, dayCardFor } from "./today";
import type { TodayOrder } from "./today";

const ERROR_MESSAGE = "Could not load your orders. Check your connection.";
const SKELETON_CARDS = 2;

export function HomeScreen(): React.JSX.Element {
  const today = useTodayOrders();
  const inProgress = useInProgressOrders();
  const fatigue = useFatigueStatus();
  const pending = usePendingActions(useCurrentAccount().data?.id);
  const [isPulling, setIsPulling] = useState(false);

  const { refetch: refetchToday } = today;
  const { refetch: refetchInProgress } = inProgress;
  const { refetch: refetchFatigue } = fatigue;
  const refetchAll = useCallback(
    () => Promise.all([refetchToday(), refetchInProgress(), refetchFatigue()]),
    [refetchToday, refetchInProgress, refetchFatigue],
  );

  // La primera carga ya la hace cada query al montar: solo se vuelve a pedir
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

  const todayData = today.data;
  const inProgressData = inProgress.data;
  const fatigueState = fatigue.data?.state;
  const list = useMemo(
    () =>
      todayData && inProgressData
        ? buildTodayList(todayData, inProgressData, pending)
        : null,
    [todayData, inProgressData, pending],
  );
  const hasError = today.isError || inProgress.isError || fatigue.isError;

  const openOrder = (id: string): void => router.push(`/orders/${id}`);
  const openActive = (id: string): void => router.push(`/active/${id}`);
  const openEntry = ({ order, badge }: TodayOrder): void =>
    badge === "in-progress" ? openActive(order.id) : openOrder(order.id);

  const dayCard = list && fatigueState ? dayCardFor(fatigueState, list) : null;
  // Con el día empezado y sin órdenes, la tarjeta ya dice que no hay órdenes.
  const cardSaysEmpty = dayCard?.kind === "done";
  const isShowingError = hasError && !(list && fatigueState);
  const header = (
    <View style={styles.header}>
      <HomeHeader />
      <View style={styles.banner}>
        <ComplianceBanner />
      </View>
      <IncidentNotices
        style={styles.notices}
        onOpen={(draftId) => router.push(`/incidents/new?draft=${draftId}`)}
      />
      <View style={styles.reportButton}>
        <ReportIncidentButton />
      </View>
      <View style={styles.body}>
        <View style={styles.dateBlock}>
          <Text style={styles.date}>{formatMelbourneLongDate(new Date())}</Text>
          <Text accessibilityRole="header" style={styles.heading}>
            Your day
          </Text>
        </View>
        {dayCard && list ? (
          <DayCard
            card={dayCard}
            hasOrders={list.length > 0}
            onOpenOrder={openOrder}
            onOpenActive={openActive}
          />
        ) : null}
        <Text accessibilityRole="header" style={styles.section}>
          {"Today's orders"}
        </Text>
      </View>
    </View>
  );

  const empty = isShowingError ? (
    <View style={[styles.body, styles.listTop]}>
      <View style={styles.errorBox}>
        <Text accessibilityLiveRegion="polite" style={styles.errorText}>
          {ERROR_MESSAGE}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Try again"
          onPress={() => void refetchAll()}
          style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
        >
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    </View>
  ) : list === null || !fatigueState ? (
    <Skeleton />
  ) : (
    <View style={[styles.body, styles.listTop]}>
      {cardSaysEmpty ? null : (
        <Text style={styles.emptyText}>No orders for today yet.</Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Refresh"
        onPress={() => void refetchAll()}
        style={({ pressed }) => [
          styles.refresh,
          pressed && styles.refreshPressed,
        ]}
      >
        <Text style={styles.refreshText}>Refresh</Text>
      </Pressable>
    </View>
  );

  return (
    <FlatList
      testID="home-list"
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={list && fatigueState ? list : []}
      keyExtractor={(entry) => entry.order.id}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      renderItem={({ item }) => (
        <View style={styles.item}>
          <OrderCard entry={item} onPress={() => openEntry(item)} />
        </View>
      )}
      refreshControl={
        <RefreshControl refreshing={isPulling} onRefresh={onRefresh} />
      }
    />
  );
}

function Skeleton(): React.JSX.Element {
  return (
    <View
      testID="home-skeleton"
      accessibilityRole="progressbar"
      accessibilityLabel="Loading your orders"
      style={styles.body}
    >
      {Array.from({ length: SKELETON_CARDS }, (_, index) => (
        <View key={index} style={styles.skeletonCard} />
      ))}
    </View>
  );
}

const SKELETON_HEIGHT = 140;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingBottom: spacing.xl },
  header: { gap: spacing.sm },
  banner: { paddingHorizontal: spacing.xl },
  notices: { paddingHorizontal: spacing.xl },
  reportButton: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
  body: { gap: spacing.md, paddingHorizontal: spacing.xl },
  dateBlock: { gap: spacing.xs },
  date: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  heading: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  section: {
    marginTop: spacing.sm,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  item: { paddingTop: spacing.md, paddingHorizontal: spacing.xl },
  listTop: { paddingTop: spacing.md },
  refresh: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  refreshPressed: { backgroundColor: semantic.info.background },
  refreshText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.primary,
  },
  emptyText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  errorBox: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.danger.background,
  },
  errorText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  retry: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
  },
  pressed: { backgroundColor: colors.primaryPressed },
  retryText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
  skeletonCard: {
    height: SKELETON_HEIGHT,
    borderRadius: radius.xl,
    backgroundColor: colors.border,
  },
});
