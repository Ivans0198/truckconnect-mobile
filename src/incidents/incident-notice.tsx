import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Text } from "@/ui/text";

import { useCurrentAccount } from "@/auth/use-current-account";
import { noticeKeyOf, type QueueNotice } from "@/offline/types";
import { useQueueNotices } from "@/offline/queue-store";
import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { useIncidentDraftStore } from "./draft-store";

type IncidentNoticeData = Extract<QueueNotice, { subject: "incident" }>;

type IncidentNoticeProps = {
  notice: IncidentNoticeData;
  onOpen: (draftId: string) => void;
  onDismiss: () => void;
};

// El aviso de un reporte que el back no aceptó: dice por qué, que se puede
// corregir y cuándo se borra. Cerrarlo no toca el borrador.
export function IncidentNotice({
  notice,
  onOpen,
  onDismiss,
}: IncidentNoticeProps): React.JSX.Element {
  return (
    <View
      accessible
      accessibilityLabel="Report not sent"
      accessibilityLiveRegion="polite"
      style={styles.notice}
    >
      <Text style={styles.message}>{notice.message}</Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open report"
          onPress={() => onOpen(notice.draftId)}
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
        >
          <Text style={styles.openText}>Open report</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={onDismiss}
          style={styles.dismiss}
        >
          <Text style={styles.dismissText}>Dismiss</Text>
        </Pressable>
      </View>
    </View>
  );
}

type IncidentNoticesProps = {
  onOpen: (draftId: string) => void;
  // El margen del contenedor solo existe si hay avisos.
  style?: StyleProp<ViewStyle>;
};

// Los avisos `incident` del conductor de la sesión, uno por borrador que sigue
// guardado. Nunca muestra un aviso `order`: ese es de la pantalla de la orden.
export function IncidentNotices({
  onOpen,
  style,
}: IncidentNoticesProps): React.JSX.Element | null {
  const driverId = useCurrentAccount().data?.id;
  const { notices, dismiss } = useQueueNotices();
  const drafts = useIncidentDraftStore((state) => state.drafts);
  const visible = notices.flatMap((notice) =>
    driverId !== undefined &&
    notice.subject === "incident" &&
    drafts[notice.draftId]?.driverId === driverId
      ? [notice]
      : [],
  );
  if (visible.length === 0) return null;
  return (
    <View style={[styles.list, style]}>
      {visible.map((notice) => (
        <IncidentNotice
          key={notice.draftId}
          notice={notice}
          onOpen={onOpen}
          onDismiss={() => dismiss(noticeKeyOf(notice))}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  notice: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.danger.background,
  },
  message: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.md,
  },
  open: {
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: semantic.danger.accent,
  },
  pressed: { opacity: 0.8 },
  openText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  dismiss: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
  },
  dismissText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
