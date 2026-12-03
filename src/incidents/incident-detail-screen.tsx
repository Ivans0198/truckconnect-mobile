import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { LoadError } from "@/ui/states/load-error";
import { loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { failureFromThrown } from "@/api/api-failure";
import { FormButton } from "@/compliance/form-button";
import { formatMelbourneDateTime } from "@/format/time";
import { goBack } from "@/orders/order-header";
import {
  colors,
  fontFamily,
  fontSize,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { IncidentUnavailableError, useIncident } from "./detail-query";
import { EvidenceViewer } from "./evidence-viewer";
import { isRedacted, reasonTextOf, titleTextOf } from "./labels";
import { StatusBadge } from "./status-badge";
import type { Incident } from "./types";

const SCREEN_TITLE = "Incident";
const UNAVAILABLE_TEXT = "This report isn't available";
const SUBJECT = "this report";
const SKELETON_BLOCKS = [200];
const REDACTED_TEXT =
  "This report's details were cleared under the retention policy";
const INCIDENTS_PATH = "/incidents";
const BACK_ARROW_PATH = "M15 19l-7-7 7-7";
const ICON_SIZE = 28;
const ICON_STROKE_WIDTH = 2;

function backToList(): void {
  router.replace(INCIDENTS_PATH);
}

function Field({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function Dates({ incident }: { incident: Incident }): React.JSX.Element {
  return (
    <>
      <Field
        label="Created"
        value={formatMelbourneDateTime(incident.createdAt)}
      />
      {incident.reviewedAt !== null && (
        <Field
          label="Reviewed"
          value={formatMelbourneDateTime(incident.reviewedAt)}
        />
      )}
      {incident.solvedAt !== null && (
        <Field
          label="Solved"
          value={formatMelbourneDateTime(incident.solvedAt)}
        />
      )}
    </>
  );
}

function IncidentBody({
  incident,
  onRefreshLinks,
}: {
  incident: Incident;
  onRefreshLinks: () => void;
}): React.JSX.Element {
  if (isRedacted(incident)) {
    return (
      <>
        <Text accessibilityRole="header" style={styles.notice}>
          {REDACTED_TEXT}
        </Text>
        <Field label="Reason" value={reasonTextOf(incident)} />
        <Dates incident={incident} />
      </>
    );
  }
  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {titleTextOf(incident)}
      </Text>
      <Field label="Reason" value={reasonTextOf(incident)} />
      {incident.description !== null && (
        <Field label="Description" value={incident.description} />
      )}
      {incident.orderNumber !== null && (
        <Field label="Order" value={incident.orderNumber} />
      )}
      <Dates incident={incident} />
      {incident.evidence.length > 0 && (
        <View style={styles.field}>
          <Text style={styles.label}>Evidence</Text>
          <EvidenceViewer
            evidence={incident.evidence}
            onRefreshLinks={onRefreshLinks}
          />
        </View>
      )}
    </>
  );
}

function Message({
  text,
  children,
}: {
  text: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={styles.message}>
      <Text accessibilityLiveRegion="polite" style={styles.messageText}>
        {text}
      </Text>
      {children}
    </View>
  );
}

export function IncidentDetailScreen({
  incidentId,
}: {
  incidentId: string;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { data, error, isError, refetch } = useIncident(incidentId);

  function renderContent(): React.JSX.Element | null {
    if (isError && error instanceof IncidentUnavailableError) {
      return (
        <Message text={UNAVAILABLE_TEXT}>
          <FormButton
            label="Back to my incidents"
            variant="primary"
            onPress={backToList}
          />
        </Message>
      );
    }
    if (isError) {
      return (
        <View style={styles.message}>
          <LoadError
            subject={SUBJECT}
            failure={failureFromThrown(error)}
            onRetry={() => void refetch()}
          />
        </View>
      );
    }
    if (!data) {
      return (
        <View style={styles.message}>
          <Skeleton label={loadingLabel(SUBJECT)} blocks={SKELETON_BLOCKS} />
        </View>
      );
    }
    return (
      <ScrollView tabIndex={0} contentContainerStyle={styles.content}>
        <StatusBadge status={data.status} />
        <IncidentBody incident={data} onRefreshLinks={() => void refetch()} />
      </ScrollView>
    );
  }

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
        <Text accessibilityRole="header" style={styles.screenTitle}>
          {SCREEN_TITLE}
        </Text>
      </View>
      {renderContent()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.xl,
  },
  iconButton: {
    width: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
  screenTitle: {
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
  },
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  title: {
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
  },
  notice: {
    color: colors.text,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
  },
  field: { gap: spacing.xs },
  label: {
    color: colors.textMuted,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
  },
  value: {
    color: colors.text,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.lead,
  },
  message: {
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  messageText: {
    color: colors.text,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
  },
});
