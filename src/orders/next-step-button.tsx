import { useEffect, useRef, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import * as Haptics from "expo-haptics";
import {
  GestureDetector,
  useExclusiveGestures,
  usePanGesture,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import Svg, { Path } from "react-native-svg";

import { Text } from "@/ui/text";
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

export const ARROW_PATH = "M14 5l7 7m0 0l-7 7m7-7H3";
const CHECK_PATH = "M5 13l4 4L19 7";
const ARROW_SIZE = 24;
const ARROW_STROKE = 2.5;

// Tras cada deslizamiento el control descansa un momento: la pantalla ya
// muestra el paso siguiente y otro seguido lo saltaría.
export const NEXT_STEP_LOCK_MS = 1500;

// Fracción del recorrido del pulgar a partir de la cual el soltar confirma.
export const SWIPE_THRESHOLD = 0.85;

// El pulgar es tocable: no baja del mínimo del conductor.
export const THUMB_SIZE = TOUCH_TARGET_MIN;

const TRACK_PADDING = spacing.sm;
// Cuánto se asoma el pulgar a la derecha cuando solo se toca el control.
const BOUNCE_DISTANCE = 18;
const BOUNCE_MS = 140;

export const THUMB_GESTURE_ID = "next-step-thumb";
// El id con que Maestro encuentra el pulgar para deslizarlo.
export const THUMB_TEST_ID = "next-step-thumb";
export const TAP_GESTURE_ID = "next-step-tap";

// Recorrido útil del pulgar para una pista del ancho dado.
export function swipeTravel(trackWidth: number): number {
  return Math.max(0, trackWidth - 2 * TRACK_PADDING - THUMB_SIZE);
}

type NextStepButtonProps = {
  label: string;
  onPress: () => void;
  // Todavía no se puede dar el paso: el control no responde y, si hay motivo,
  // se lee debajo.
  isDisabled?: boolean;
  disabledReason?: string | null;
};

// El control verde grande del mockup 03, ahora un deslizador: el conductor
// arrastra el pulgar a la derecha para confirmar. Un toque suelto no avanza la
// orden (el teléfono va en el soporte del camión). El cambio se guarda en el
// teléfono al instante, así que no hay estado de espera: solo la confirmación
// corta tras el deslizamiento.
export function NextStepButton({
  label,
  onPress,
  isDisabled = false,
  disabledReason = null,
}: NextStepButtonProps): React.JSX.Element {
  const reduceMotion = useReducedMotion();
  const [confirmedLabel, setConfirmedLabel] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // La etiqueta y onPress vigentes cuando el conductor suelta: el gesto vive
  // en el hilo de UI y no debe quedarse con los de un render anterior.
  const latest = useRef({ label, onPress, isDisabled });
  useEffect(() => {
    latest.current = { label, onPress, isDisabled };
  });
  const isLocked = useRef(false);

  const thumbX = useSharedValue(0);
  const travel = useSharedValue(0);
  const locked = useSharedValue(false);
  const crossed = useSharedValue(false);

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  const onLayout = (event: LayoutChangeEvent): void => {
    travel.value = swipeTravel(event.nativeEvent.layout.width);
  };

  const settle = (to: number): void => {
    thumbX.value = reduceMotion ? to : withSpring(to);
  };

  const complete = (): void => {
    if (isLocked.current || latest.current.isDisabled) return;
    isLocked.current = true;
    locked.value = true;
    const { label: doneLabel, onPress: advance } = latest.current;
    setConfirmedLabel(doneLabel);
    settle(travel.value);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    timer.current = setTimeout(() => {
      timer.current = null;
      isLocked.current = false;
      locked.value = false;
      crossed.value = false;
      setConfirmedLabel(null);
      thumbX.value = 0;
    }, NEXT_STEP_LOCK_MS);
    advance();
  };

  const buzzThreshold = (): void => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const pan = usePanGesture({
    testID: THUMB_GESTURE_ID,
    enabled: !isDisabled,
    // No le roba el scroll vertical a la pantalla: solo activa con movimiento
    // horizontal claro y falla si el dedo sube o baja primero.
    activeOffsetX: [-12, 12],
    failOffsetY: [-16, 16],
    onUpdate: (event) => {
      "worklet";
      if (locked.value) return;
      const next = Math.min(Math.max(event.translationX, 0), travel.value);
      thumbX.value = next;
      const past = travel.value > 0 && next >= SWIPE_THRESHOLD * travel.value;
      if (past !== crossed.value) {
        crossed.value = past;
        if (past) scheduleOnRN(buzzThreshold);
      }
    },
    onDeactivate: (event) => {
      "worklet";
      if (locked.value) return;
      // Un gesto cancelado por el sistema no es un soltar del conductor.
      const done =
        !event.canceled &&
        travel.value > 0 &&
        thumbX.value >= SWIPE_THRESHOLD * travel.value;
      crossed.value = false;
      if (done) {
        scheduleOnRN(complete);
      } else {
        thumbX.value = reduceMotion ? 0 : withSpring(0);
      }
    },
  });

  const tap = useTapGesture({
    testID: TAP_GESTURE_ID,
    enabled: !isDisabled,
    onDeactivate: () => {
      "worklet";
      // Un toque suelto no avanza: solo sugiere el gesto con un rebote.
      if (locked.value || reduceMotion) return;
      thumbX.value = withSequence(
        withTiming(BOUNCE_DISTANCE, { duration: BOUNCE_MS }),
        withSpring(0),
      );
    },
  });

  const gesture = useExclusiveGestures(pan, tap);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));
  const fillStyle = useAnimatedStyle(() => ({
    // En reposo no hay pista llena: el control se ve como el mockup.
    width: thumbX.value > 0 ? thumbX.value + THUMB_SIZE + 2 * TRACK_PADDING : 0,
  }));

  // Los textos se apagan al acercarse el pulgar: ni se cortan bajo él ni se
  // leen sobre la pista llena (blanco sobre emerald600 no llega a AA).
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      thumbX.value,
      [0, 0.4 * travel.value],
      [1, 0],
      Extrapolation.CLAMP,
    ),
  }));

  const isConfirmed = confirmedLabel !== null;

  const slider = (
    <GestureDetector gesture={gesture}>
      <View
        testID="next-step-track"
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={
          isDisabled ? (disabledReason ?? undefined) : "Swipe right to confirm"
        }
        accessibilityState={{ disabled: isConfirmed || isDisabled }}
        // Para la web, y solo al bloquear: en el teléfono pisaría al de arriba.
        aria-disabled={isDisabled ? true : undefined}
        accessibilityActions={[{ name: "activate" }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "activate") complete();
        }}
        onLayout={onLayout}
        style={[styles.button, isDisabled && styles.buttonDisabled]}
      >
        <Animated.View style={[styles.fill, fillStyle]} />
        <Animated.View style={[styles.texts, fadeStyle]}>
          <Text style={[styles.kicker, isDisabled && styles.textDisabled]}>
            Next step
          </Text>
          <Text style={[styles.label, isDisabled && styles.textDisabled]}>
            {label}
          </Text>
          <Text style={[styles.hint, isDisabled && styles.textDisabled]}>
            {isDisabled ? "Not available yet" : "Swipe to confirm"}
          </Text>
        </Animated.View>
        {/* Siempre montada y vacía en reposo: TalkBack anuncia el cambio de
            texto de una región viva, no un nodo que aparece ya escrito. */}
        <View
          style={[styles.confirmation, !isConfirmed && styles.hidden]}
          pointerEvents="none"
        >
          <Text accessibilityLiveRegion="polite" style={styles.doneText}>
            {isConfirmed ? `Done: ${confirmedLabel}` : ""}
          </Text>
        </View>
        <Animated.View
          testID={THUMB_TEST_ID}
          style={[styles.thumb, thumbStyle]}
        >
          {isConfirmed ? (
            <Icon path={CHECK_PATH} color={palette.emerald700} />
          ) : (
            <Icon
              path={ARROW_PATH}
              color={isDisabled ? palette.slate400 : palette.emerald700}
            />
          )}
        </Animated.View>
      </View>
    </GestureDetector>
  );

  return (
    <View style={styles.control}>
      {slider}
      {/* Siempre montada: TalkBack anuncia el cambio de una región viva. */}
      <Text
        accessibilityLiveRegion="polite"
        style={disabledReason === null ? styles.noReason : styles.reason}
      >
        {disabledReason ?? ""}
      </Text>
    </View>
  );
}

function Icon({
  path,
  color,
}: {
  path: string;
  color: string;
}): React.JSX.Element {
  return (
    <Svg width={ARROW_SIZE} height={ARROW_SIZE} viewBox="0 0 24 24">
      <Path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={ARROW_STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  control: { gap: spacing.sm },
  buttonDisabled: { backgroundColor: palette.slate200 },
  textDisabled: { color: palette.slate700 },
  reason: {
    textAlign: "center",
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
  // Sin motivo no ocupa lugar, ni el hueco que lo separa del control.
  noReason: { position: "absolute", width: 0, height: 0 },
  button: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: TRACK_PADDING,
    paddingRight: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: palette.emerald700,
    overflow: "hidden",
  },
  // Pista que se llena detrás del pulgar mientras se arrastra.
  fill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: palette.emerald600,
  },
  thumb: {
    position: "absolute",
    left: TRACK_PADDING,
    top: "50%",
    marginTop: -THUMB_SIZE / 2,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.onPrimary,
  },
  texts: {
    flex: 1,
    marginLeft: THUMB_SIZE + spacing.md,
    paddingVertical: spacing.xs,
  },
  kicker: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: palette.emerald100,
    textTransform: "uppercase",
  },
  label: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
  hint: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: palette.emerald100,
  },
  // Estado de confirmación: pista llena en el verde de éxito del sistema, con
  // texto verde oscuro para pasar AA.
  confirmation: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: semantic.success.background,
    borderWidth: 1,
    borderColor: semantic.success.accent,
    borderRadius: radius.xl,
    paddingLeft: spacing.lg,
    paddingRight: THUMB_SIZE + 2 * TRACK_PADDING,
  },
  hidden: { opacity: 0 },
  doneText: {
    textAlign: "center",
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: palette.emerald700,
  },
});
