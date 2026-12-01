import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { FormButton } from "@/compliance/form-button";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

const CHECK_PATH = "M5 13l4 4L19 7";
const BADGE_SIZE = 96;
const CHECK_SIZE = 56;
const CHECK_STROKE = 3;

// Sin confeti: una confirmación clara y un botón grande para volver a Home
// (research R12).
export const QUEUED_MESSAGE = "Saved. It will sync when you're back online";

// Con el POD en la cola la entrega no se registró todavía: el mensaje lo dice.
export function PodSuccess({
  orderNumber,
  isQueued = false,
}: {
  orderNumber: string;
  isQueued?: boolean;
}): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.screen,
        { paddingTop: insets.top, paddingBottom: insets.bottom + spacing.lg },
      ]}
    >
      <View style={styles.body}>
        <View style={styles.badge}>
          <Svg
            width={CHECK_SIZE}
            height={CHECK_SIZE}
            viewBox="0 0 24 24"
            fill="none"
          >
            <Path
              d={CHECK_PATH}
              stroke={colors.onPrimary}
              strokeWidth={CHECK_STROKE}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={styles.title}
        >
          {isQueued ? QUEUED_MESSAGE : "Delivery complete"}
        </Text>
        <Text style={styles.order}>{orderNumber}</Text>
      </View>
      <FormButton
        label="Back to Home"
        variant="success"
        onPress={() => router.dismissTo("/")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: spacing.lg,
    backgroundColor: colors.background,
  },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
  },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: semantic.success.accent,
  },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
    textAlign: "center",
  },
  order: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
});
