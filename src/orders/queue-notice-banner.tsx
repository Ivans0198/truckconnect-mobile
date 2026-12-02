import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import type { QueueNotice } from "@/offline/types";
import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

type QueueNoticeBannerProps = { notice: QueueNotice; onDismiss: () => void };

// Lo que el back rechazó de la cola: el conductor lo lee y lo cierra.
export function QueueNoticeBanner({
  notice,
  onDismiss,
}: QueueNoticeBannerProps): React.JSX.Element {
  return (
    <View accessibilityLiveRegion="polite" style={styles.banner}>
      <Text style={styles.message}>{notice.message}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
        onPress={onDismiss}
        style={styles.dismiss}
      >
        <Text style={styles.dismissText}>Dismiss</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: semantic.danger.background,
  },
  message: {
    fontFamily: fontFamily.semibold,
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
