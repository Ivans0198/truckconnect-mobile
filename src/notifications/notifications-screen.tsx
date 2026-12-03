import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from "react-native";
import { EmptyState } from "@/ui/states/empty-state";
import { LoadError } from "@/ui/states/load-error";
import { loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import { viewStateOf } from "@/ui/states/view-state";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { failureFromThrown } from "@/api/api-failure";
import { useNow } from "@/fatigue/use-now";
import {
  colors,
  fontFamily,
  fontSize,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { useMarkAllRead, useMarkRead } from "./mutations";
import { NotificationRow } from "./notification-row";
import {
  NOTIFICATIONS_PAGE_SIZE,
  UNREAD_COUNT_KEY,
  useNotifications,
  useUnreadCount,
  type AppNotification,
} from "./queries";

const SUBJECT = "your notifications";
const EMPTY_TEXT = "You're all caught up";
const MARK_READ_ERROR = "Couldn't mark it as read. Try again.";
const MARK_ALL_ERROR = "Couldn't mark them all as read. Try again.";
const BACK_ARROW_PATH = "M15 19l-7-7 7-7";
const ICON_SIZE = 28;
const ICON_STROKE_WIDTH = 2;
const SKELETON_BLOCKS = [88, 88, 88, 88];
const END_REACHED_THRESHOLD = 0.5;

export function NotificationsScreen(): React.JSX.Element {
  const router = useRouter();
  const client = useQueryClient();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const list = useNotifications();
  const unread = useUnreadCount();
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  const [isPulling, setIsPulling] = useState(false);

  // Al cerrar la lista, la campana de Home se pone al día (FR-027).
  useEffect(
    () => () => {
      void client.invalidateQueries({ queryKey: UNREAD_COUNT_KEY });
    },
    [client],
  );

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);

  const { refetch: refetchList } = list;
  const onRefresh = useCallback(async () => {
    setIsPulling(true);
    try {
      await Promise.all([
        refetchList(),
        client.invalidateQueries({ queryKey: UNREAD_COUNT_KEY }),
      ]);
    } finally {
      setIsPulling(false);
    }
  }, [client, refetchList]);

  const view = viewStateOf(list, (data) => data.pages[0]?.items.length === 0);
  const items: AppNotification[] =
    list.data?.pages.flatMap((page) => page.items) ?? [];
  const hasUnread = (unread.data ?? 0) > 0;
  const actionError = markRead.isError
    ? MARK_READ_ERROR
    : markAllRead.isError
      ? MARK_ALL_ERROR
      : null;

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
          Notifications
        </Text>
      </View>
      {hasUnread && list.data ? (
        <View style={styles.markAllRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mark all read"
            accessibilityState={{ busy: markAllRead.isPending }}
            disabled={markAllRead.isPending}
            onPress={() => {
              markRead.reset();
              markAllRead.mutate();
            }}
            style={({ pressed }) => [
              styles.markAll,
              (pressed || markAllRead.isPending) && styles.pressed,
            ]}
          >
            <Text style={styles.markAllText}>Mark all read</Text>
          </Pressable>
        </View>
      ) : null}
      {actionError ? (
        <Text accessibilityLiveRegion="polite" style={styles.actionError}>
          {actionError}
        </Text>
      ) : null}
      {view.status === "error" ? (
        <View style={styles.padded}>
          <LoadError
            subject={SUBJECT}
            failure={view.failure}
            onRetry={() => void refetchList()}
          />
        </View>
      ) : view.status === "loading" ? (
        <View style={styles.padded}>
          <Skeleton label={loadingLabel(SUBJECT)} blocks={SKELETON_BLOCKS} />
        </View>
      ) : view.status === "empty" ? (
        <View style={styles.padded}>
          <EmptyState message={EMPTY_TEXT} />
        </View>
      ) : (
        <FlatList
          testID="notifications-list"
          data={items}
          initialNumToRender={NOTIFICATIONS_PAGE_SIZE}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <NotificationRow
              notification={item}
              now={now}
              onPress={(id) => {
                markAllRead.reset();
                markRead.mutate(id);
              }}
            />
          )}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={Separator}
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator
                accessibilityLabel="Loading more notifications"
                color={colors.primary}
                style={styles.footer}
              />
            ) : list.isFetchNextPageError ? (
              <View style={styles.footerError}>
                <LoadError
                  subject={SUBJECT}
                  failure={failureFromThrown(list.error)}
                  variant="section"
                  onRetry={() => void list.fetchNextPage()}
                />
              </View>
            ) : undefined
          }
          onEndReached={() => {
            if (
              list.hasNextPage &&
              !list.isFetchingNextPage &&
              !list.isFetchNextPageError
            ) {
              void list.fetchNextPage();
            }
          }}
          onEndReachedThreshold={END_REACHED_THRESHOLD}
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
  markAllRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.surface,
  },
  markAll: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
  },
  markAllText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.primary,
  },
  actionError: {
    padding: spacing.lg,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
    backgroundColor: semantic.danger.background,
  },
  pressed: { opacity: 0.6 },
  padded: { flex: 1, padding: spacing.xl },
  listContent: { flexGrow: 1, padding: spacing.xl },
  footer: { paddingVertical: spacing.lg },
  footerError: { marginTop: spacing.md },
  separator: { height: spacing.md },
});
