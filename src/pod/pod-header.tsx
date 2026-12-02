import { router } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import {
  cameraColors,
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { discardDraft, draftKeyOf, usePodDraftStore } from "./draft-store";
import { type Captured, DiscardDialog } from "./discard-dialog";
import type { PodOrder } from "./pod-files";
import { type PodTone, StepIndicator } from "./step-indicator";
import type { PodStep } from "./types";

const CLOSE_PATH = "M6 6l12 12M18 6L6 18";
const ICON_SIZE = 28;
const ICON_STROKE = 2.5;
const DISCARD_ERROR = "The delivery could not be discarded. Try again.";

type PodHeaderProps = {
  orderNumber: string;
  step: PodStep;
  order: PodOrder;
  // El paso de la cámara es oscuro como el mockup 15; los demás, claros.
  tone?: PodTone;
};

// X, "Complete Delivery", el número y el indicador de pasos. La X y el botón
// atrás de Android desde el paso 1 abren el diálogo de descarte.
export function PodHeader({
  orderNumber,
  step,
  order,
  tone = "light",
}: PodHeaderProps): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const [isAsking, setIsAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isFirstStep = step === "photo";
  const isDark = tone === "dark";
  const captured = usePodDraftStore((s): Captured => {
    const draft = s.drafts[draftKeyOf(order)];
    if (draft === undefined || draft.photo === null) return "nothing";
    return draft.signature === null ? "photo" : "photoAndSignature";
  });

  useEffect(() => {
    if (!isFirstStep) return undefined;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        setIsAsking(true);
        return true;
      },
    );
    return () => subscription.remove();
  }, [isFirstStep]);

  async function discard(): Promise<void> {
    try {
      await discardDraft(order);
    } catch (cause) {
      console.error("POD draft could not be discarded", cause);
      setIsAsking(false);
      setError(DISCARD_ERROR);
      return;
    }
    setIsAsking(false);
    router.dismissTo(`/active/${order.orderId}`);
  }

  return (
    <View
      style={[
        styles.header,
        isDark && styles.headerDark,
        { paddingTop: insets.top + spacing.sm },
      ]}
    >
      <View style={styles.top}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={() => {
            setError(null);
            setIsAsking(true);
          }}
          style={({ pressed }) => [
            styles.close,
            isDark && styles.closeDark,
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
              d={CLOSE_PATH}
              stroke={isDark ? cameraColors.text : colors.text}
              strokeWidth={ICON_STROKE}
              strokeLinecap="round"
            />
          </Svg>
        </Pressable>
        <View style={[styles.titles, isDark && styles.titlesDark]}>
          <Text
            accessibilityRole="header"
            style={[styles.title, isDark && styles.titleDark]}
          >
            Complete Delivery
          </Text>
          <Text style={[styles.number, isDark && styles.numberDark]}>
            {orderNumber}
          </Text>
        </View>
        {isDark ? <View style={styles.close} /> : null}
      </View>
      <StepIndicator step={step} tone={tone} />
      {error === null ? null : (
        <Text accessibilityLiveRegion="assertive" style={styles.error}>
          {error}
        </Text>
      )}
      <DiscardDialog
        visible={isAsking}
        captured={captured}
        onDiscard={() => void discard()}
        onKeepEditing={() => setIsAsking(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headerDark: {
    backgroundColor: cameraColors.background,
    borderBottomColor: cameraColors.background,
  },
  top: { flexDirection: "row", alignItems: "center" },
  close: {
    width: TOUCH_TARGET_MIN,
    height: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
  },
  closeDark: {
    borderWidth: 1,
    borderColor: cameraColors.panelBorder,
    backgroundColor: cameraColors.panel,
  },
  pressed: { opacity: 0.6 },
  titles: { flex: 1, marginLeft: spacing.sm },
  titlesDark: { alignItems: "center" },
  title: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  titleDark: { color: cameraColors.textMuted },
  numberDark: { color: cameraColors.text },
  number: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  error: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
