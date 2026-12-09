import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import { usePendingCount } from "@/offline/queue-store";
import { formatChangeCount } from "@/ui/states/pending-sync-badge";
import { ConfirmDialog } from "@/ui/confirm-dialog";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
  semantic,
} from "@/theme/tokens";

import { signOut } from "./sign-out";
import { useCurrentAccount } from "./use-current-account";

// Heroicon del botón de 14_driver_profile.html.
const LOGOUT_ICON_PATH =
  "M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1";
const ICON_SIZE = 20;
const ICON_STROKE_WIDTH = 2;

function unsyncedMessage(count: number): string {
  const verb = count === 1 ? "hasn't" : "haven't";
  return `${formatChangeCount(count)} ${verb} synced yet. They stay on this phone and are sent when you sign in again.`;
}

export function SignOutButton(): React.JSX.Element {
  const [isConfirming, setIsConfirming] = useState(false);
  const pendingCount = usePendingCount(useCurrentAccount().data?.id);

  const confirm = (): void => {
    setIsConfirming(false);
    void signOut();
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => setIsConfirming(true)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Svg
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 24 24"
          fill="none"
        >
          <Path
            d={LOGOUT_ICON_PATH}
            stroke={semantic.danger.accent}
            strokeWidth={ICON_STROKE_WIDTH}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
        <Text style={styles.label}>Log out</Text>
      </Pressable>
      <ConfirmDialog
        visible={isConfirming}
        title="Log out?"
        message={pendingCount === 0 ? undefined : unsyncedMessage(pendingCount)}
        confirmLabel="Log out"
        cancelLabel="Cancel"
        onConfirm={confirm}
        onCancel={() => setIsConfirming(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: semantic.danger.accent,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: semantic.danger.background },
  label: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: semantic.danger.accent,
  },
});
