import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Text } from "@/ui/text";

import { useNow } from "@/fatigue/use-now";
import { useActiveVehicles } from "@/profile/queries";
import { EmptyState } from "@/ui/states/empty-state";
import { LoadError } from "@/ui/states/load-error";
import { loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import { viewStateOf } from "@/ui/states/view-state";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { summarizeDocuments } from "./attention";
import { AttentionBanner } from "./attention-banner";
import { ComplianceDocumentCard } from "./document-card";
import { ComplianceIcon } from "./icons";
import { missingDocTypes } from "./missing";
import { MissingDocumentCard } from "./missing-document-card";
import { useComplianceDocuments } from "./queries";
import type { DocType } from "./types";

const SUBJECT = "your documents";
const SKELETON_BLOCKS = [112, 112, 112] as const;
const INFO_ICON_SIZE = 20;
const ALERTS_TEXT =
  "We notify you 90, 60, 30, 14 and 7 days before expiry. At 7 days you can finish current orders but can't accept new ones until you renew.";

export function ComplianceScreen(): React.JSX.Element {
  const router = useRouter();
  const documents = useComplianceDocuments();
  const vehicles = useActiveVehicles();
  const now = useNow();
  const [isPulling, setIsPulling] = useState(false);

  const { refetch, data } = documents;
  const { refetch: refetchVehicles, data: activeVehicles } = vehicles;
  const missing = useMemo(
    () => (data ? missingDocTypes(data, activeVehicles) : []),
    [data, activeVehicles],
  );
  const summary = useMemo(
    () => (data ? summarizeDocuments(data, now) : null),
    [data, now],
  );
  const view = viewStateOf(documents, (items) => items.length === 0);

  // La primera carga ya la hace la query al montar: solo se vuelve a pedir
  // cuando la pestaña recupera el foco.
  const isFirstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (isFirstFocus.current) {
        isFirstFocus.current = false;
        return;
      }
      void refetch();
      void refetchVehicles();
    }, [refetch, refetchVehicles]),
  );

  const onRefresh = useCallback(async () => {
    setIsPulling(true);
    try {
      await Promise.all([refetch(), refetchVehicles()]);
    } finally {
      setIsPulling(false);
    }
  }, [refetch, refetchVehicles]);

  const openForm = (docType?: DocType): void => {
    router.push(docType ? `/documents/new?type=${docType}` : "/documents/new");
  };

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          Compliance
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add document"
          onPress={() => openForm()}
          style={({ pressed }) => [styles.add, pressed && styles.pressed]}
        >
          <Text style={styles.addText}>+</Text>
        </Pressable>
      </View>
      <ScrollView
        testID="compliance-scroll"
        // Sin tarjetas con botón, el área que se desplaza no tendría nada
        // enfocable para quien navega con teclado (axe: scrollable-region).
        focusable
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={isPulling} onRefresh={onRefresh} />
        }
      >
        {view.status === "loading" ? (
          <Skeleton label={loadingLabel(SUBJECT)} blocks={SKELETON_BLOCKS} />
        ) : null}
        {view.status === "error" ? (
          <LoadError
            subject={SUBJECT}
            failure={view.failure}
            onRetry={() => void refetch()}
          />
        ) : null}
        {(view.status === "ready" || view.status === "empty") && summary ? (
          <>
            <AttentionBanner summary={summary} missing={missing} />
            {missing.map((docType) => (
              <MissingDocumentCard
                key={docType}
                docType={docType}
                onAdd={openForm}
              />
            ))}
          </>
        ) : null}
        {view.status === "empty" ? (
          <EmptyState
            message="No documents yet"
            description="Add your licence and the vehicle papers so you can keep taking orders."
            action={{
              label: "Add your first document",
              onPress: () => openForm(),
            }}
          />
        ) : null}
        {view.status === "ready" && summary ? (
          <>
            <Text style={styles.sectionLabel}>
              {`Your documents · ${summary.cards.length} total`}
            </Text>
            {summary.cards.map((card) => (
              <ComplianceDocumentCard
                key={card.docType}
                card={card}
                onUpload={openForm}
              />
            ))}
            <View style={styles.info}>
              <View style={styles.infoHeader}>
                <ComplianceIcon
                  name="info"
                  color={semantic.info.accent}
                  size={INFO_ICON_SIZE}
                />
                <Text style={styles.infoTitle}>How alerts work</Text>
              </View>
              <Text style={styles.infoText}>{ALERTS_TEXT}</Text>
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.surface,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  add: {
    width: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: semantic.info.background,
  },
  addText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.display,
    color: colors.primary,
  },
  pressed: { opacity: 0.85 },
  content: { gap: spacing.lg, padding: spacing.xl },
  info: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.info.background,
  },
  infoTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: semantic.info.text,
  },
  infoText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.info.text,
  },
  sectionLabel: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  infoHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
