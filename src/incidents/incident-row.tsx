import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { formatMelbourneDate, formatMelbourneDateTime } from "@/format/time";
import { PendingSyncBadge } from "@/ui/states/pending-sync-badge";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import { INCIDENT_STATUS_LABELS, reasonTextOf, titleTextOf } from "./labels";
import { StatusBadge } from "./status-badge";
import type {
  Incident,
  PendingIncidentAction,
  RejectedIncidentDraft,
} from "./types";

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

// Un reporte que el back rechazó: vuelve a ser borrador y abre el formulario.
// Dice cuánto falta para que se borre.
export function NotSentIncidentRow({
  draft,
  deletionText,
  isUrgent,
  onPress,
}: {
  draft: RejectedIncidentDraft;
  deletionText: string;
  isUrgent: boolean;
  onPress: (id: string) => void;
}): React.JSX.Element {
  const title = draft.form.title;
  const reason = reasonTextOf({
    reason: draft.form.reason ?? "OTHER",
    reasonOther: draft.form.reasonOther === "" ? null : draft.form.reasonOther,
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${reason}, Not sent, ${deletionText}`}
      onPress={() => onPress(draft.id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.reason}>{reason}</Text>
      <View style={styles.footer}>
        <Text style={[styles.date, isUrgent && styles.urgent]}>
          {deletionText}
        </Text>
        <View style={[styles.notSent, styles.badgeEnd]}>
          <Text style={styles.notSentText}>Not sent</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notSent: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: semantic.danger.accent,
    backgroundColor: semantic.danger.background,
  },
  urgent: { fontFamily: fontFamily.semibold, color: semantic.danger.text },
  notSentText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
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
