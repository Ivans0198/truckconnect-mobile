import { Pressable, StyleSheet, Text, View } from "react-native";

import { formatMelbourneDate, formatMelbourneDateTime } from "@/format/time";
import { PendingSyncBadge } from "@/orders/pending-sync-badge";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { INCIDENT_STATUS_LABELS, reasonTextOf, titleTextOf } from "./labels";
import { StatusBadge } from "./status-badge";
import type { Incident, PendingIncidentAction } from "./types";

type IncidentRowProps = {
  incident: Incident;
  onPress: (id: string) => void;
};

// Un reporte redactado llega sin título: la fila lo dice y no se rompe.
export function IncidentRow({
  incident,
  onPress,
}: IncidentRowProps): React.JSX.Element {
  const title = titleTextOf(incident);
  const reason = reasonTextOf(incident);
  const date = formatMelbourneDate(incident.createdAt);
  const status = INCIDENT_STATUS_LABELS[incident.status];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${reason}, ${date}, ${status}`}
      onPress={() => onPress(incident.id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.reason}>{reason}</Text>
      <View style={styles.footer}>
        <Text style={styles.date}>{date}</Text>
        <StatusBadge status={incident.status} />
      </View>
    </Pressable>
  );
}

// Un reporte en la cola: todavía no existe en el back, así que la fila no abre
// nada. Lleva la hora del toque y la marca "Pending sync".
export function PendingIncidentRow({
  action,
}: {
  action: PendingIncidentAction;
}): React.JSX.Element {
  const title = action.body.title;
  const reason = reasonTextOf({
    reason: action.body.reason,
    reasonOther: action.body.reasonOther ?? null,
  });
  const time = formatMelbourneDateTime(action.createdAt);

  return (
    <View
      accessible
      accessibilityLabel={`${title}, ${reason}, ${time}, Pending sync`}
      style={styles.row}
    >
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.reason}>{reason}</Text>
      <View style={styles.footer}>
        <Text style={styles.date}>{time}</Text>
        <View style={styles.badgeEnd}>
          <PendingSyncBadge />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: TOUCH_TARGET_MIN,
    gap: spacing.xs,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.6 },
  title: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  reason: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  // Si la fecha ocupa el ancho, la marca baja pero sigue a la derecha.
  badgeEnd: { marginLeft: "auto" },
  date: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
});
