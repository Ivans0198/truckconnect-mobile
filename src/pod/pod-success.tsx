import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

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
const CLOCK_HANDS_PATH = "M12 7v5l3 2";
const CLOCK_RADIUS = 9;
const BADGE_SIZE = 96;
const CHECK_SIZE = 56;
const CHECK_STROKE = 3;

export const QUEUED_MESSAGE = "Saved. It will sync when you're back online";
// Con red, el POD solo espera a que terminen de subir los archivos extra (o su
// reintento).
export const SENDING_MESSAGE = "Saved. It will be sent shortly";

// Sin confeti: una confirmación clara y un botón grande para volver a Home
// (research R12). Con el POD en la cola la entrega no se registró todavía: el
// título lo dice.
export function PodSuccess({
  orderNumber,
  isQueued = false,
  isSendingNow = false,
}: {
  orderNumber: string;
  isQueued?: boolean;
  isSendingNow?: boolean;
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
        <View style={[styles.badge, isQueued && styles.badgePending]}>
          <Svg
            width={CHECK_SIZE}
            height={CHECK_SIZE}
            viewBox="0 0 24 24"
            fill="none"
          >
            {isQueued ? (
              <>
                <Circle
                  cx={12}
                  cy={12}
                  r={CLOCK_RADIUS}
                  stroke={colors.onPrimary}
                  strokeWidth={CHECK_STROKE}
                />
                <Path
                  d={CLOCK_HANDS_PATH}
                  stroke={colors.onPrimary}
                  strokeWidth={CHECK_STROKE}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            ) : (
              <Path
                d={CHECK_PATH}
                stroke={colors.onPrimary}
                strokeWidth={CHECK_STROKE}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
          </Svg>
        </View>
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={styles.title}
        >
          {isQueued
            ? isSendingNow
              ? SENDING_MESSAGE
              : QUEUED_MESSAGE
            : "Delivery complete"}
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
  // Guardada en el teléfono, no enviada: ámbar como "Pending sync" en Home.
  badgePending: { backgroundColor: semantic.warning.accent },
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
