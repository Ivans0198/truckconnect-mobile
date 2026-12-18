import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ApiFailure } from "@/api/api-failure";
import { FormButton } from "@/compliance/form-button";
import { LoadError } from "@/ui/states/load-error";
import { loadingLabel } from "@/ui/states/messages";
import { Skeleton } from "@/ui/states/skeleton";
import { goBack } from "./order-header";
import { NEUTRAL_STATUS_LABEL } from "./order-status-label";
import { colors, fontFamily, fontSize, spacing } from "@/theme/tokens";

const ORDER_SUBJECT = "this order";
export const UNAVAILABLE = "This order is no longer assigned to you";
const SKELETON_BLOCKS = [160, 120, 200];

// Una pantalla que solo dice algo (y, a veces, qué hacer): lo que el detalle y
// la orden activa muestran cuando no hay orden que trabajar.
export function MessageScreen({
  message,
  isAnnounced = false,
  notice = null,
  detailsOrderId,
}: {
  message: string;
  isAnnounced?: boolean;
  notice?: React.ReactNode;
  // Con una orden, ofrece su detalle de solo lectura.
  detailsOrderId?: string;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.message, { paddingTop: insets.top + spacing.xl }]}>
      {notice}
      <Text
        accessibilityRole={isAnnounced ? undefined : "header"}
        accessibilityLiveRegion={isAnnounced ? "polite" : undefined}
        style={styles.messageText}
      >
        {message}
      </Text>
      {detailsOrderId !== undefined && (
        <FormButton
          label="View details"
          variant="primary"
          onPress={() => router.push(`/orders/${detailsOrderId}`)}
        />
      )}
      <FormButton
        label="Back to Home"
        variant={detailsOrderId === undefined ? "primary" : "secondary"}
        onPress={() => router.replace("/")}
      />
    </View>
  );
}

export function Unavailable({
  notice = null,
}: {
  notice?: React.ReactNode;
}): React.JSX.Element {
  return <MessageScreen message={UNAVAILABLE} notice={notice} />;
}

// El estado de una orden que no cargó, con el texto común y la salida "Back".
// Sin reintento cuando reintentar no arregla nada (lo decide `LoadError`).
export function OrderLoadError({
  failure,
  onRetry,
}: {
  failure: ApiFailure;
  onRetry: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.message, { paddingTop: insets.top + spacing.xl }]}>
      <LoadError
        subject={ORDER_SUBJECT}
        failure={failure}
        onRetry={onRetry}
        variant="section"
      />
      <FormButton label="Back" onPress={goBack} />
    </View>
  );
}

export function OrderSkeleton(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        styles.content,
        { paddingTop: insets.top + spacing.xl },
      ]}
    >
      <Skeleton label={loadingLabel(ORDER_SUBJECT)} blocks={SKELETON_BLOCKS} />
    </View>
  );
}

// El estado que el back mandó no está en el contrato: se dice sin inventar.
export function UnknownStatus({
  notice = null,
}: {
  notice?: React.ReactNode;
}): React.JSX.Element {
  return <MessageScreen message={NEUTRAL_STATUS_LABEL} notice={notice} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.lg, padding: spacing.xl },
  message: {
    flex: 1,
    gap: spacing.lg,
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },
  messageText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
});
