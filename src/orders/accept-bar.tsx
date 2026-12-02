import {
  onlineManager,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FormButton } from "@/compliance/form-button";
import {
  describeBlockReason,
  useOrderAcceptance,
} from "@/fatigue/order-acceptance";
import {
  FATIGUE_KEY,
  useFatigueStatus,
  useWeekSummary,
} from "@/fatigue/queries";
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
import { LocationRationale } from "@/tracking/location-rationale";
import {
  getLocationPermission,
  requestLocationPermissions,
} from "@/tracking/permissions";

import { acceptAndStart, acceptAvailabilityOf } from "./accept-and-start";
import type { AcceptAvailability, AcceptOutcome } from "./accept-and-start";
import { describeActionError, RATE_LIMITED_MESSAGE } from "./action-error";
import { ORDERS_KEY, useInProgressOrders } from "./queries";
import type { Order } from "./types";

const ARROW_PATH = "M14 5l7 7m0 0l-7 7m7-7H3";
const ARROW_SIZE = 20;
const ARROW_STROKE = 2.5;
const OFFLINE_TEXT = "The order was not accepted.";
const GENERIC_FAILURE = "Something went wrong. Try again.";

function failureMessage(outcome: AcceptOutcome | undefined): string | null {
  switch (outcome?.kind) {
    case undefined:
    case "started":
      return null;
    case "offline":
      return describeActionError({ kind: "offline" }, OFFLINE_TEXT);
    case "rate-limited":
      return RATE_LIMITED_MESSAGE;
    case "failed":
      return outcome.message;
  }
}

function useAcceptAvailability(order: Order): {
  availability: AcceptAvailability;
  recheck: () => void;
} {
  const acceptance = useOrderAcceptance();
  const fatigue = useFatigueStatus();
  const week = useWeekSummary();
  const inProgress = useInProgressOrders();
  const otherInProgress = inProgress.data?.some(
    (other) => other.id !== order.id,
  );
  const availability = acceptAvailabilityOf({
    acceptance,
    dayState: fatigue.data?.state,
    otherInProgress,
    loadFailed: fatigue.isError || week.isError || inProgress.isError,
  });
  const { refetch: refetchFatigue } = fatigue;
  const { refetch: refetchWeek } = week;
  const { refetch: refetchInProgress } = inProgress;
  const recheck = (): void => {
    void refetchFatigue();
    void refetchWeek();
    void refetchInProgress();
  };
  return { availability, recheck };
}

function useAccept(order: Order) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => acceptAndStart(order.id),
    retry: 0,
    // Sin red hay que decirlo, no dejar el pedido en pausa.
    networkMode: "always",
    onSuccess: (outcome) => {
      if (outcome.kind === "started") router.replace(`/active/${order.id}`);
    },
    // Aunque falle a mitad (el día ya empezó, la orden ya se aceptó), lo que
    // se ve tiene que ponerse al día.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ORDERS_KEY });
      void queryClient.invalidateQueries({ queryKey: FATIGUE_KEY });
    },
  });
}

// La barra fija de abajo: "Accept & Start" y "Reject order".
export function AcceptBar({ order }: { order: Order }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { availability, recheck } = useAcceptAvailability(order);
  const accept = useAccept(order);
  const [isExplaining, setIsExplaining] = useState(false);

  // Mientras se esperan los permisos el botón aún no está "pending": sin esta
  // guarda un segundo toque lanzaría otro acceptAndStart.
  const isStarting = useRef(false);

  const start = async (): Promise<void> => {
    if (isStarting.current) return;
    isStarting.current = true;
    try {
      // La explicación va antes del aviso del sistema, solo la primera vez. Sin
      // red no hay nada que aceptar: se deja que el aviso de "sin red" salga.
      // Si el permiso no se puede leer, la orden se acepta igual (FR-030).
      const permission = onlineManager.isOnline()
        ? await getLocationPermission().catch(() => "granted" as const)
        : "granted";
      if (permission === "undetermined") {
        setIsExplaining(true);
        return;
      }
      await accept.mutateAsync().catch(() => undefined);
    } finally {
      isStarting.current = false;
    }
  };

  const continueFromExplanation = async (): Promise<void> => {
    if (isStarting.current) return;
    isStarting.current = true;
    try {
      await requestLocationPermissions().catch(() => undefined);
      setIsExplaining(false);
      await accept.mutateAsync().catch(() => undefined);
    } finally {
      isStarting.current = false;
    }
  };

  const failure =
    failureMessage(accept.data) ?? (accept.isError ? GENERIC_FAILURE : null);

  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
      {isExplaining ? (
        <LocationRationale onContinue={() => void continueFromExplanation()} />
      ) : (
        <>
          <Notice availability={availability} onRetry={recheck} />
          {failure ? (
            <Text accessibilityLiveRegion="polite" style={styles.error}>
              {failure}
            </Text>
          ) : null}
          <AcceptButton
            availability={availability}
            isPending={accept.isPending}
            onPress={() => void start()}
          />
        </>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/orders/${order.id}/reject`)}
        style={({ pressed }) => [styles.reject, pressed && styles.pressed]}
      >
        <Text style={styles.rejectText}>Reject order</Text>
      </Pressable>
    </View>
  );
}

type AcceptButtonProps = {
  availability: AcceptAvailability;
  isPending: boolean;
  onPress: () => void;
};

function AcceptButton({
  availability,
  isPending,
  onPress,
}: AcceptButtonProps): React.JSX.Element {
  const isEnabled = availability.kind === "available" && !isPending;
  const startsDay = availability.kind === "available" && availability.startsDay;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !isEnabled, busy: isPending }}
      disabled={!isEnabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.accept,
        !isEnabled && styles.acceptDisabled,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.acceptRow}>
        <Text style={styles.acceptText}>
          {isPending ? "Accepting..." : "Accept & Start"}
        </Text>
        {isPending ? null : (
          <Svg width={ARROW_SIZE} height={ARROW_SIZE} viewBox="0 0 24 24">
            <Path
              d={ARROW_PATH}
              fill="none"
              stroke={colors.onPrimary}
              strokeWidth={ARROW_STROKE}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        )}
      </View>
      {startsDay ? <Text style={styles.startsDay}>Starts your day</Text> : null}
    </Pressable>
  );
}

type NoticeProps = { availability: AcceptAvailability; onRetry: () => void };

// Por qué el botón no se puede usar, o nada si se puede.
function Notice({
  availability,
  onRetry,
}: NoticeProps): React.JSX.Element | null {
  switch (availability.kind) {
    case "available":
      return null;
    case "busy":
      return (
        <Text accessibilityLiveRegion="polite" style={styles.warning}>
          Finish your current order first
        </Text>
      );
    case "blocked":
      return (
        <View accessibilityLiveRegion="polite" style={styles.blocked}>
          {availability.reasons.map((reason) => {
            const text = describeBlockReason(reason);
            return (
              <Text key={text} style={styles.blockedText}>
                {text}
              </Text>
            );
          })}
        </View>
      );
    case "checking":
      return (
        <Text accessibilityLiveRegion="polite" style={styles.checking}>
          Checking whether you can accept this order...
        </Text>
      );
    case "check-failed":
      return (
        <View style={styles.blocked}>
          <Text accessibilityLiveRegion="polite" style={styles.blockedText}>
            Could not check whether you can accept this order.
          </Text>
          <FormButton label="Try again" onPress={onRetry} />
        </View>
      );
  }
}

const styles = StyleSheet.create({
  bar: {
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  accept: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: palette.emerald700,
  },
  acceptDisabled: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
  acceptRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  acceptText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
  startsDay: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.onPrimary,
  },
  reject: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
  },
  rejectText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: palette.slate600,
  },
  warning: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: semantic.warning.background,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
  blocked: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: semantic.danger.background,
  },
  blockedText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  checking: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  error: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: semantic.danger.background,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
