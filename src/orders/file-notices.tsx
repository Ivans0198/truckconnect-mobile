import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { useCurrentAccount } from "@/auth/use-current-account";
import { useQueueNotices } from "@/offline/queue-store";
import { noticeKeyOf } from "@/offline/types";
import { spacing } from "@/theme/tokens";

import { QueueNoticeBanner } from "./queue-notice-banner";

// Los archivos que no se enviaron o no se borraron. Sin `orderId`, los de
// todas las órdenes del conductor.
export function FileNotices({
  orderId,
  style,
}: {
  orderId?: string;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element | null {
  const driverId = useCurrentAccount().data?.id;
  const { notices, dismiss } = useQueueNotices();
  const own = notices.filter(
    (notice) =>
      notice.subject === "order" &&
      driverId !== undefined &&
      notice.filesDriverId === driverId &&
      (orderId === undefined || notice.orderId === orderId),
  );
  // Sin avisos no deja ni el hueco.
  if (own.length === 0) return null;
  return (
    <View style={[styles.list, style]}>
      {own.map((notice) => (
        <QueueNoticeBanner
          key={noticeKeyOf(notice)}
          notice={notice}
          onDismiss={() => dismiss(noticeKeyOf(notice))}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.sm } });
