import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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

import { useCurrentAccount } from "@/auth/use-current-account";
import { failureFromThrown } from "@/api/api-failure";
import {
  colors,
  fontFamily,
  fontSize,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { useQueueStore } from "@/offline/queue-store";

import { useIncidentDraftStore } from "./draft-store";
import { IncidentNotices } from "./incident-notice";
import {
  IncidentRow,
  NotSentIncidentRow,
  PendingIncidentRow,
} from "./incident-row";
import { useMyIncidents } from "./list-query";
import { notSentRowsOf, pendingRowsOf } from "./local-rows";
import type { Incident, LocalIncidentRow } from "./types";

const SUBJECT = "your reports";
const EMPTY_TEXT = "No incidents yet";
const EMPTY_DESCRIPTION =
  "Reports you send to the office will show up here with their status.";
const SKELETON_BLOCKS = [96, 96, 96];
const END_REACHED_THRESHOLD = 0.5;
const BACK_ARROW_PATH = "M15 19l-7-7 7-7";
const ICON_SIZE = 28;
const ICON_STROKE_WIDTH = 2;

export function MyIncidentsScreen(): React.JSX.Element {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const list = useMyIncidents();
  const driverId = useCurrentAccount().data?.id;
  const actions = useQueueStore((state) => state.actions);
  const drafts = useIncidentDraftStore((state) => state.drafts);
  // Los días que faltan se cuentan desde que se abre la pantalla.
  const [now] = useState(Date.now);
  // Los rechazados van primero: son los que vencen.
  const pending = useMemo(
    () => [
      ...notSentRowsOf(drafts, driverId, now),
      ...pendingRowsOf(actions, driverId),
    ],
    [actions, drafts, driverId, now],
  );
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

  const openDraft = useCallback(
    (id: string) => router.push(`/incidents/new?draft=${id}`),
    [router],
  );

  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);

  const view = viewStateOf(list, () => false);
  const items: Incident[] =
    list.data?.pages.flatMap((page) => page.items) ?? [];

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
          My incidents
        </Text>
      </View>
      <IncidentNotices style={styles.notices} onOpen={openDraft} />
      {view.status === "error" ? (
        <View style={styles.padded}>
          <PendingRows rows={pending} onOpenDraft={openDraft} />
          <LoadError
            subject={SUBJECT}
            failure={view.failure}
            variant="section"
            onRetry={() => void refetch()}
          />
        </View>
      ) : view.status === "loading" ? (
        <View style={styles.padded}>
          <PendingRows rows={pending} onOpenDraft={openDraft} />
          <Skeleton label={loadingLabel(SUBJECT)} blocks={SKELETON_BLOCKS} />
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
          ListHeaderComponent={
            <PendingRows rows={pending} onOpenDraft={openDraft} />
          }
          ItemSeparatorComponent={Separator}
          ListFooterComponent={
            list.isFetchingNextPage ? (
              <ActivityIndicator
                accessibilityLabel="Loading more reports"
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
          ListEmptyComponent={
            pending.length === 0 ? (
              <EmptyState
                message={EMPTY_TEXT}
                description={EMPTY_DESCRIPTION}
                action={{
                  label: "Report incident",
                  onPress: () => router.push("/incidents/new"),
                }}
              />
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

// Los reportes en la cola, arriba de los del back.
function PendingRows({
  rows,
  onOpenDraft,
}: {
  rows: LocalIncidentRow[];
  onOpenDraft: (id: string) => void;
}): React.JSX.Element | null {
  if (rows.length === 0) return null;
  return (
    <View style={styles.pendingRows}>
      {rows.map((row) =>
        row.kind === "pending" ? (
          <PendingIncidentRow key={row.action.id} action={row.action} />
        ) : (
          <NotSentIncidentRow
            key={row.draft.id}
            draft={row.draft}
            deletionText={row.deletionText}
            isUrgent={row.isUrgent}
            onPress={onOpenDraft}
          />
        ),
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
  notices: { paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  padded: { padding: spacing.xl },
  listContent: { flexGrow: 1, padding: spacing.xl },
  pendingRows: { gap: spacing.md, marginBottom: spacing.md },
  separator: { height: spacing.md },
  footer: { paddingVertical: spacing.lg },
  footerError: { marginTop: spacing.md },
  pressed: { opacity: 0.6 },
});
