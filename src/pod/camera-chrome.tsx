import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import {
  cameraColors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

const SHUTTER_SIZE = 84;
const SHUTTER_RING_WIDTH = 4;
const SHUTTER_INNER_GAP = 20;
const HINT_MAX_WIDTH = 260;
const HAIRLINE = 1;
const ICON_SIZE = 20;
const CORNER = 32;
const CORNER_WIDTH = 4;
const BOLT_PATH = "M13 2L4 14h7l-1 8 9-12h-7l1-8z";

type CameraChromeProps = {
  isFlashOn: boolean;
  onToggleFlash: () => void;
  onShutter: () => void;
  errorMessage: string | null;
  // El visor: la cámara en el teléfono, la foto fija en web.
  children: React.ReactNode;
};

// Lo que rodea al visor en el mockup 15: el encuadre de esquinas, las
// indicaciones, el aviso, el flash y el disparador. Sin botón de galería: la
// foto tiene que salir de la cámara (FR-008).
export function CameraChrome({
  isFlashOn,
  onToggleFlash,
  onShutter,
  errorMessage,
  children,
}: CameraChromeProps): React.JSX.Element {
  // La barra de navegación de Android tapa el pie si no se suma su alto.
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.screen, { paddingBottom: spacing.lg + insets.bottom }]}
    >
      <View style={styles.viewfinder}>
        {children}
        <View testID="camera-frame" pointerEvents="none" style={styles.frame}>
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
        </View>
        <View pointerEvents="none" style={styles.hintWrap}>
          <View style={styles.hint}>
            <Text style={styles.hintTitle}>Capture the unloaded cargo</Text>
            <Text style={styles.hintText}>Frame all pallets in the photo</Text>
          </View>
        </View>
      </View>
      <View style={styles.notice}>
        <View aria-hidden importantForAccessibility="no-hide-descendants">
          <Svg
            width={ICON_SIZE}
            height={ICON_SIZE}
            viewBox="0 0 24 24"
            fill="none"
          >
            <Circle
              cx={12}
              cy={12}
              r={9}
              stroke={cameraColors.textMuted}
              strokeWidth={2}
            />
            <Path
              d="M12 11v5M12 8v.01"
              stroke={cameraColors.textMuted}
              strokeWidth={2}
              strokeLinecap="round"
            />
          </Svg>
        </View>
        <Text style={styles.noticeText}>
          Photo will be timestamped and geotagged automatically
        </Text>
      </View>
      {errorMessage === null ? null : (
        <Text accessibilityLiveRegion="assertive" style={styles.error}>
          {errorMessage}
        </Text>
      )}
      <View style={styles.controls}>
        <View style={styles.side} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Take photo"
          onPress={onShutter}
          style={({ pressed }) => [styles.shutter, pressed && styles.pressed]}
        >
          <View style={styles.shutterCore} />
        </Pressable>
        <View style={styles.side}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isFlashOn ? "Flash on" : "Flash off"}
            accessibilityState={{ selected: isFlashOn }}
            onPress={onToggleFlash}
            style={({ pressed }) => [
              styles.flash,
              isFlashOn && styles.flashOn,
              pressed && styles.pressed,
            ]}
          >
            <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
              <Path
                d={BOLT_PATH}
                fill={isFlashOn ? cameraColors.background : "none"}
                stroke={isFlashOn ? cameraColors.background : cameraColors.text}
                strokeWidth={2}
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
        </View>
      </View>
      <Text style={styles.caption}>
        Tap to capture · Hold steady for best quality
      </Text>
    </View>
  );
}

const corner = {
  position: "absolute",
  width: CORNER,
  height: CORNER,
  borderColor: cameraColors.frame,
} as const;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    gap: spacing.md,
    backgroundColor: cameraColors.background,
  },
  viewfinder: { flex: 1, overflow: "hidden" },
  frame: { ...StyleSheet.absoluteFill, margin: spacing.lg },
  corner,
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderLeftWidth: CORNER_WIDTH,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
  },
  hintWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  hint: {
    maxWidth: HINT_MAX_WIDTH,
    alignItems: "center",
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: cameraColors.panel,
  },
  hintTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: cameraColors.text,
    textAlign: "center",
  },
  hintText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: cameraColors.textMuted,
    textAlign: "center",
  },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.xl,
    borderWidth: HAIRLINE,
    borderColor: cameraColors.panelBorder,
    backgroundColor: cameraColors.panel,
  },
  noticeText: {
    flex: 1,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: cameraColors.text,
  },
  error: {
    marginHorizontal: spacing.lg,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: cameraColors.text,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
  },
  side: { width: TOUCH_TARGET_MIN, alignItems: "flex-end" },
  shutter: {
    width: SHUTTER_SIZE,
    height: SHUTTER_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    borderWidth: SHUTTER_RING_WIDTH,
    borderColor: cameraColors.shutterRing,
  },
  shutterCore: {
    width: SHUTTER_SIZE - SHUTTER_INNER_GAP,
    height: SHUTTER_SIZE - SHUTTER_INNER_GAP,
    borderRadius: radius.full,
    backgroundColor: cameraColors.shutterRing,
  },
  flash: {
    width: TOUCH_TARGET_MIN,
    height: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
    borderWidth: HAIRLINE,
    borderColor: cameraColors.panelBorder,
    backgroundColor: cameraColors.panel,
  },
  flashOn: { backgroundColor: cameraColors.text },
  pressed: { opacity: 0.7 },
  caption: {
    paddingHorizontal: spacing.lg,
    textAlign: "center",
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: cameraColors.textMuted,
  },
});
