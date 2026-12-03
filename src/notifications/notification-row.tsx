import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { labelFor } from "@/format/enum-label";
import { formatNotificationTime } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  palette,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import type { AppNotification } from "./queries";

// El contrato declara `type` como texto libre: solo se nombran los tipos que
// la app conoce y el resto se ve con la etiqueta neutra (C-1).
export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  COMPLIANCE_EXPIRING: "Compliance",
};
export const UNKNOWN_NOTIFICATION_TYPE_LABEL = "Notification";

type NotificationRowProps = {
  notification: AppNotification;
  now: Date;
  onPress: (id: string) => void;
};

// Una sin leer se distingue por la palabra "New", el título en negrita y la
// barra de acento; el color solo refuerza.
export function NotificationRow({
  notification,
  now,
  onPress,
}: NotificationRowProps): React.JSX.Element {
  const isUnread = !notification.read;
  const time = formatNotificationTime(
    notification.sentAt ?? notification.createdAt,
    now,
  );
  const typeLabel = labelFor(
    NOTIFICATION_TYPE_LABELS,
    notification.type,
    UNKNOWN_NOTIFICATION_TYPE_LABEL,
  );
  const label = `${isUnread ? "Unread, " : ""}${typeLabel}, ${notification.title}, ${notification.body}, ${time}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !isUnread }}
      disabled={!isUnread}
      onPress={() => onPress(notification.id)}
      style={({ pressed }) => [
        styles.row,
        isUnread && styles.unread,
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.type}>{typeLabel}</Text>
      <View style={styles.top}>
        <Text style={[styles.title, isUnread && styles.titleUnread]}>
          {notification.title}
        </Text>
        <Text style={styles.time}>{time}</Text>
      </View>
      <Text style={styles.body}>{notification.body}</Text>
      {isUnread ? <Text style={styles.badge}>New</Text> : null}
    </Pressable>
  );
}

const ACCENT_BAR_WIDTH = 4;

const styles = StyleSheet.create({
  row: {
    minHeight: TOUCH_TARGET_MIN,
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: ACCENT_BAR_WIDTH,
    backgroundColor: colors.surface,
  },
  unread: {
    borderLeftColor: semantic.info.accent,
    backgroundColor: semantic.info.background,
  },
  pressed: { opacity: 0.7 },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  title: {
    flex: 1,
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.text,
  },
  type: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: palette.slate600,
  },
  titleUnread: { fontFamily: fontFamily.bold },
  time: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: palette.slate600,
  },
  body: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
  },
  badge: {
    alignSelf: "flex-start",
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: semantic.info.text,
  },
});
