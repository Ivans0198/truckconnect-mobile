import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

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

import type { StopName } from "./lifecycle";
import { callContact, openNavigation } from "./open-links";
import { stopOf } from "./stop-details";
import type { Order } from "./types";

// Heroicons "exclamation-circle" sólido, el de la nota del mockup 03.
const NOTE_ICON =
  "M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z";
const NOTE_ICON_SIZE = 20;
const TAIL_LIFT_TEXT = "Tail-lift required";

// La parada que toca en la orden activa, como el mockup 03: navegar, la
// dirección, contacto y ventana en dos columnas, la nota y llamar al contacto.
export function ActiveStopCard({
  order,
  stop,
  hasNavigation,
}: {
  order: Order;
  stop: StopName;
  hasNavigation: boolean;
}): React.JSX.Element {
  const details = stopOf(order, stop);
  const target =
    stop === "pickup"
      ? { lat: order.pickupLat, lng: order.pickupLng }
      : { lat: order.deliveryLat, lng: order.deliveryLng };
  const contact = details.contactName ?? details.contactPhone;
  const phone = details.contactPhone;
  return (
    <>
      {hasNavigation && (
        <ActionButton
          label={
            stop === "pickup" ? "Navigate to pickup" : "Navigate to delivery"
          }
          onPress={() => void openNavigation(target)}
        />
      )}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.kicker}>
          {stop === "pickup" ? "Pick up at" : "Drop off at"}
        </Text>
        <View>
          <Text style={styles.address}>{details.address}</Text>
          <Text style={styles.place}>{details.place}</Text>
        </View>
        {contact !== null || details.window !== null ? (
          <View style={styles.grid}>
            {contact !== null && <Field label="Contact" value={contact} />}
            {details.window !== null && (
              <Field label="Window" value={details.window} />
            )}
          </View>
        ) : null}
        <Note
          instructions={details.instructions}
          hasTailLift={order.requiresTailLift}
        />
        {phone !== null ? (
          <ActionButton
            label="Call site contact"
            onPress={() => void callContact(phone)}
            isLink
          />
        ) : null}
      </View>
    </>
  );
}

function Field({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.JSX.Element {
  return (
    <View>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue}>{value}</Text>
    </View>
  );
}

// Lo que el conductor no puede pasar por alto, en la caja ámbar del mockup.
function Note({
  instructions,
  hasTailLift,
}: {
  instructions: string | null;
  hasTailLift: boolean;
}): React.JSX.Element | null {
  if (instructions === null && !hasTailLift) return null;
  return (
    <View style={styles.note}>
      <Svg width={NOTE_ICON_SIZE} height={NOTE_ICON_SIZE} viewBox="0 0 20 20">
        <Path d={NOTE_ICON} fill={semantic.warning.accent} />
      </Svg>
      <View style={styles.noteTexts}>
        <Text style={[styles.noteText, styles.noteStrong]}>Note:</Text>
        {instructions !== null && (
          <Text style={styles.noteText}>{instructions}</Text>
        )}
        {hasTailLift && (
          <Text style={[styles.noteText, styles.noteStrong]}>
            {TAIL_LIFT_TEXT}
          </Text>
        )}
      </View>
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  isLink = false,
}: {
  label: string;
  onPress: () => void;
  isLink?: boolean;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        !isLink && styles.outlined,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.actionText, isLink && styles.linkText]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  kicker: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  address: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  place: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  grid: {
    gap: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  fieldLabel: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  fieldValue: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.text,
  },
  note: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.amber200,
    backgroundColor: semantic.warning.background,
  },
  noteTexts: { flex: 1 },
  noteText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
  noteStrong: { fontFamily: fontFamily.bold },
  action: {
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
  },
  outlined: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
  actionText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  linkText: { color: colors.primary },
});
