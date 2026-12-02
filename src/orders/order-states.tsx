import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";
import { goBack } from "./order-header";
import { colors, fontFamily, fontSize, radius, spacing } from "@/theme/tokens";

const LOAD_ERROR = "Could not load this order. Check your connection.";
export const UNAVAILABLE = "This order is no longer assigned to you";
const SKELETON_BLOCKS = [160, 120, 200];

// Una pantalla que solo dice algo (y, a veces, qué hacer): lo que el detalle y
// la orden activa muestran cuando no hay orden que trabajar.
export function MessageScreen({
  message,
  isAnnounced = false,
  notice = null,
}: {
  message: string;
  isAnnounced?: boolean;
  notice?: React.ReactNode;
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
      <FormButton
        label="Back to Home"
        variant="primary"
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

export function LoadError({
  onRetry,
}: {
  onRetry: () => void;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.message, { paddingTop: insets.top + spacing.xl }]}>
      <Text accessibilityLiveRegion="polite" style={styles.messageText}>
        {LOAD_ERROR}
      </Text>
      <FormButton label="Try again" variant="primary" onPress={onRetry} />
      <FormButton label="Back" onPress={goBack} />
    </View>
  );
}

export function Skeleton(): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading the order"
      style={[
        styles.screen,
        styles.content,
        { paddingTop: insets.top + spacing.xl },
      ]}
    >
      {SKELETON_BLOCKS.map((height) => (
        <View key={height} style={[styles.skeleton, { height }]} />
      ))}
    </View>
  );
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
  skeleton: { borderRadius: radius.xl, backgroundColor: colors.border },
});
