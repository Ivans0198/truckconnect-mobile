import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { failureFromThrown } from "@/api/api-failure";
import { formatMelbourneDate, formatWeekday } from "@/format/time";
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
import { loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import { viewStateOf } from "@/ui/states/view-state";
import { Text } from "@/ui/text";

import { PastOrderRow } from "./past-order-row";
import { groupByDay, PAST_ORDERS_DAYS, usePastOrders } from "./past-orders";

const SUBJECT = "your past orders";
const EMPTY_MESSAGE = "No past orders";
const EMPTY_DESCRIPTION = `Delivered and cancelled orders from the last ${PAST_ORDERS_DAYS} days will show up here.`;
const LOAD_MORE_LABEL = "Load more";
const SKELETON_BLOCKS = [120, 120, 120];
const BACK_ARROW_PATH = "M15 19l-7-7 7-7";
const ICON_SIZE = 28;
const ICON_STROKE_WIDTH = 2;

export function PastOrdersScreen(): React.JSX.Element {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // La ventana de 30 días se fija al abrir la pantalla.
  const [now] = useState(() => new Date());
  const list = usePastOrders(now);
  const [isPulling, setIsPulling] = useState(false);

  const { refetch } = list;
  const onRefresh = useCallback(async () => {
    setIsPulling(true);
    try {
      await refetch();
    } finally {
      setIsPulling(false);
    }
  }, [refetch]);

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);
  const openOrder = useCallback(
    (id: string) => router.push(`/orders/${id}`),
    [router],
  );

  const view = viewStateOf(list, () => false);
  const orders = useMemo(
    () => list.data?.pages.flatMap((page) => page.items) ?? [],
    [list.data],
  );
  const sections = useMemo(
    () =>
      groupByDay(orders).map((day) => ({
        date: day.date,
        data: day.orders,
      })),
    [orders],
  );

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={goBack}
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.pressed,
          ]}
        >
          <Svg
            width={ICON_SIZE}
            height={ICON_SIZE}
            viewBox="0 0 24 24"
            fill="none"
          >
            <Path
              d={BACK_ARROW_PATH}
              stroke={colors.text}
              strokeWidth={ICON_STROKE_WIDTH}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
          Past orders
        </Text>
      </View>
      {view.status === "error" ? (
        <View style={styles.padded}>
          <LoadError
            subject={SUBJECT}
            failure={view.failure}
            variant="section"
            onRetry={() => void refetch()}
          />
        </View>
      ) : view.status === "loading" ? (
        <View style={styles.padded}>
          <Skeleton label={loadingLabel(SUBJECT)} blocks={SKELETON_BLOCKS} />
        </View>
      ) : (
        <SectionList
          testID="past-orders-list"
          sections={sections}
          keyExtractor={(order) => order.id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.listContent}
          renderSectionHeader={({ section }) => (
            <Text accessibilityRole="header" style={styles.dayHeading}>
              {`${formatWeekday(section.date)}, ${formatMelbourneDate(section.date)}`}
            </Text>
          )}
          renderItem={({ item }) => (
            <PastOrderRow order={item} onPress={openOrder} />
          )}
          ItemSeparatorComponent={Separator}
          ListEmptyComponent={
            <EmptyState
              message={EMPTY_MESSAGE}
              description={EMPTY_DESCRIPTION}
              action={{
                label: "Refresh",
                onPress: () => void refetch(),
                variant: "secondary",
              }}
            />
          }
          ListFooterComponent={
            list.isFetchNextPageError ? (
              <View style={styles.footer}>
                <LoadError
                  subject={SUBJECT}
                  failure={failureFromThrown(list.error)}
                  variant="section"
                  onRetry={() => void list.fetchNextPage()}
                />
              </View>
            ) : list.hasNextPage ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={LOAD_MORE_LABEL}
                accessibilityState={{
                  disabled: list.isFetchingNextPage,
                  busy: list.isFetchingNextPage,
                }}
                disabled={list.isFetchingNextPage}
                onPress={() => void list.fetchNextPage()}
                style={({ pressed }) => [
                  styles.loadMore,
                  pressed && styles.loadMorePressed,
                ]}
              >
                <Text style={styles.loadMoreText}>
                  {list.isFetchingNextPage ? "Loading..." : LOAD_MORE_LABEL}
                </Text>
              </Pressable>
            ) : undefined
          }
          refreshControl={
            <RefreshControl refreshing={isPulling} onRefresh={onRefresh} />
          }
        />
      )}
    </View>
  );
}

function Separator(): React.JSX.Element {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.xl,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  iconButton: {
    width: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  padded: { padding: spacing.xl },
  listContent: { flexGrow: 1, padding: spacing.xl },
  dayHeading: {
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  separator: { height: spacing.md },
  footer: { marginTop: spacing.md },
  loadMore: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  loadMorePressed: { opacity: 0.6 },
  loadMoreText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.primary,
  },
  pressed: { opacity: 0.6 },
});
