import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SectionError } from "@/fatigue/section-error";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { IncidentRow } from "./incident-row";
import { useMyIncidents } from "./list-query";
import type { Incident } from "./types";

const LOAD_ERROR = "Could not load your reports. Check your connection.";
const SKELETON_ROWS = [0, 1, 2];
const SKELETON_ROW_HEIGHT = 96;
const END_REACHED_THRESHOLD = 0.5;

export function MyIncidentsScreen(): React.JSX.Element {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const list = useMyIncidents();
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

  const openDetail = useCallback(
    (id: string) => router.push(`/incidents/${id}`),
    [router],
  );

  const items: Incident[] =
    list.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <Text accessibilityRole="header" style={styles.title}>
        My incidents
      </Text>
      {list.isError && !list.data ? (
        <View style={styles.padded}>
          <SectionError message={LOAD_ERROR} onRetry={() => void refetch()} />
        </View>
      ) : !list.data ? (
        <View
          accessibilityLabel="Loading your reports"
          style={[styles.padded, styles.skeleton]}
        >
          {SKELETON_ROWS.map((row) => (
            <View key={row} style={styles.skeletonRow} />
          ))}
        </View>
      ) : (
        <FlatList
          testID="incidents-list"
          data={items}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <IncidentRow incident={item} onPress={openDetail} />
          )}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={Separator}
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator
                accessibilityLabel="Loading more reports"
                color={colors.primary}
                style={styles.footer}
              />
            ) : list.isFetchNextPageError ? (
              <SectionError
                message={LOAD_ERROR}
                onRetry={() => void list.fetchNextPage()}
              />
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState onReport={() => router.push("/incidents/new")} />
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

function EmptyState({ onReport }: { onReport: () => void }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>No incidents yet</Text>
      <Text style={styles.emptyText}>
        Reports you send to the office will show up here with their status.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Report incident"
        onPress={onReport}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>Report incident</Text>
      </Pressable>
    </View>
  );
}

function Separator(): React.JSX.Element {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  title: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  padded: { padding: spacing.xl },
  listContent: { flexGrow: 1, padding: spacing.xl },
  separator: { height: spacing.md },
  footer: { paddingVertical: spacing.lg },
  skeleton: { gap: spacing.md },
  skeletonRow: {
    height: SKELETON_ROW_HEIGHT,
    borderRadius: radius.xl,
    backgroundColor: colors.border,
  },
  empty: {
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  emptyText: {
    textAlign: "center",
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  button: {
    minHeight: TOUCH_TARGET_MIN,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
  },
  pressed: { backgroundColor: colors.primaryPressed },
  buttonText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
});
