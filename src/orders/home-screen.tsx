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
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";
import { EmptyState } from "@/ui/states/empty-state";
import { LoadError } from "@/ui/states/load-error";
import { EMPTY_ORDERS_MESSAGE, loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import { viewStateOf } from "@/ui/states/view-state";

import { DayCard } from "./day-card";
import { FileNotices } from "./file-notices";
import { DayNotStartedNotice } from "./day-not-started-notice";
import { OrderCard } from "./order-card";
import { useInProgressOrders, useTodayOrders } from "./queries";
import { buildTodayList, dayCardFor } from "./today";
import type { TodayOrder } from "./today";

const ORDERS_SUBJECT = "your orders";
const PAST_ORDERS_LABEL = "Past orders";
const SKELETON_BLOCKS = [140, 140];
// Dos toques seguidos en "Try again" comparten el mismo pedido.
const NO_CANCEL = { cancelRefetch: false } as const;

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
    () =>
      Promise.all([
        refetchToday(NO_CANCEL),
        refetchInProgress(NO_CANCEL),
        refetchFatigue(NO_CANCEL),
      ]),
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
  // Una recarga fallida con datos ya mostrados no cambia la pantalla (E-5).
  const sections = [
    viewStateOf(today, () => false),
    viewStateOf(inProgress, () => false),
    viewStateOf(fatigue, () => false),
  ];
  const failed = sections.find((section) => section.status === "error");

  const openOrder = (id: string): void => router.push(`/orders/${id}`);
  const openActive = (id: string): void => router.push(`/active/${id}`);
  const openEntry = ({ order, badge }: TodayOrder): void =>
    badge === "in-progress" ? openActive(order.id) : openOrder(order.id);

  const dayCard = list && fatigueState ? dayCardFor(fatigueState, list) : null;
  // Con el día empezado y sin órdenes, la tarjeta ya dice que no hay órdenes.
  const cardSaysEmpty = dayCard?.kind === "done";
  const isShowingError = failed !== undefined && !(list && fatigueState);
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
      <FileNotices style={styles.fileNotices} />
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
        {dayCard?.kind === "in-progress" && !dayCard.isDayStarted ? (
          <DayNotStartedNotice />
        ) : null}
        <Text accessibilityRole="header" style={styles.section}>
          {"Today's orders"}
        </Text>
      </View>
    </View>
  );

  const empty =
    isShowingError && failed.status === "error" ? (
      <View style={[styles.body, styles.listTop]}>
        <LoadError
          subject={ORDERS_SUBJECT}
          failure={failed.failure}
          variant="section"
          onRetry={() => void refetchAll()}
        />
      </View>
    ) : list === null || !fatigueState ? (
      <View style={[styles.body, styles.listTop]}>
        <Skeleton
          label={loadingLabel(ORDERS_SUBJECT)}
          blocks={SKELETON_BLOCKS}
        />
      </View>
    ) : (
      <View style={[styles.body, styles.listTop]}>
        <EmptyState
          flush
          message={cardSaysEmpty ? undefined : EMPTY_ORDERS_MESSAGE}
          action={{
            label: "Refresh",
            onPress: () => void refetchAll(),
            variant: "secondary",
          }}
        />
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
      ListFooterComponent={
        <View style={styles.pastLinkBox}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={PAST_ORDERS_LABEL}
            onPress={() => router.push("/orders/past")}
            style={({ pressed }) => [
              styles.pastLink,
              pressed && styles.pastLinkPressed,
            ]}
          >
            <Text style={styles.pastLinkText}>{PAST_ORDERS_LABEL}</Text>
          </Pressable>
        </View>
      }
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingBottom: spacing.xl },
  header: { gap: spacing.sm },
  banner: { paddingHorizontal: spacing.xl },
  notices: { paddingHorizontal: spacing.xl },
  fileNotices: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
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
  pastLinkBox: { paddingTop: spacing.xl, paddingHorizontal: spacing.xl },
  pastLink: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  pastLinkPressed: { opacity: 0.6 },
  pastLinkText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.primary,
  },
});
