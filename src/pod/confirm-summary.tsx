import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { formatAud } from "@/format/money";
import { formatMelbourneTime } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import type { CapturedFile, PodSummary } from "./types";

const CHECK_PATH = "M5 13l4 4L19 7";
const CHECK_SIZE = 28;
const CHECK_STROKE = 3;
const THUMB_HEIGHT = 128;

type Row = { label: string; value: string };

function rowsOf(summary: PodSummary): Row[] {
  const rows: Row[] = [];
  if (summary.arrivedAt !== null) {
    rows.push({
      label: "Arrived",
      value: formatMelbourneTime(summary.arrivedAt),
    });
  }
  const unloaded = formatMelbourneTime(summary.unloadedAt);
  rows.push({
    label: "Unloaded",
    value:
      summary.timeOnSite === null
        ? unloaded
        : `${unloaded} · ${summary.timeOnSite}`,
  });
  rows.push({ label: "Signed by", value: summary.signedByName });
  if (summary.signedByRole !== null) {
    rows.push({ label: "Role", value: summary.signedByRole });
  }
  rows.push({ label: "Pallets delivered", value: String(summary.pallets) });
  return rows;
}

// La tarjeta verde "Delivered to <suburbio>" del mockup 16 con sus filas.
export function DeliveryCard({
  summary,
}: {
  summary: PodSummary;
}): React.JSX.Element {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.checkBadge}>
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
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>
            {`Delivered to ${summary.deliverySuburb}`}
          </Text>
          <Text style={styles.headerAddress}>{summary.deliveryAddress}</Text>
        </View>
      </View>
      <View style={styles.rows}>
        {rowsOf(summary).map((row) => (
          <View key={row.label} style={styles.row}>
            <Text style={styles.rowLabel}>{row.label}</Text>
            <Text style={styles.rowValue}>{row.value}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

type ProofProps = {
  summary: PodSummary;
  photo: CapturedFile;
  signature: CapturedFile;
  onOpenPhoto: () => void;
};

// Las miniaturas de lo que el conductor capturó. La foto se abre en grande.
export function ProofOfDelivery({
  summary,
  photo,
  signature,
  onOpenPhoto,
}: ProofProps): React.JSX.Element {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        Proof of delivery
      </Text>
      <View style={styles.proofRow}>
        <View style={styles.proofCard}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View the photo full size"
            onPress={onOpenPhoto}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Image
              accessibilityLabel="The delivery photo"
              source={{ uri: photo.uri }}
              resizeMode="cover"
              style={styles.thumb}
            />
          </Pressable>
          <Text style={styles.caption}>
            {`${formatMelbourneTime(summary.unloadedAt)} · ${summary.deliverySuburb} VIC`}
          </Text>
        </View>
        <View style={styles.proofCard}>
          <Image
            accessibilityLabel="The receiver's signature"
            source={{ uri: signature.uri }}
            resizeMode="contain"
            style={[styles.thumb, styles.signatureThumb]}
          />
          <Text style={styles.caption}>
            {`${summary.signedByName} · ${formatMelbourneTime(summary.signedAt)}`}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function EarningsCard({
  payoutCents,
}: {
  payoutCents: number;
}): React.JSX.Element {
  return (
    <View style={styles.earnings}>
      <Text style={styles.earningsLabel}>Earnings for this order</Text>
      <Text style={styles.earningsValue}>{formatAud(payoutCents)}</Text>
    </View>
  );
}

type FullPhotoProps = { photo: CapturedFile; onClose: () => void };

// La foto en grande, sobre la pantalla y sin Modal: el de react-native-web
// marca aria-modal sin rol y axe lo rechaza.
export function FullPhoto({
  photo,
  onClose,
}: FullPhotoProps): React.JSX.Element {
  return (
    <View style={styles.overlay}>
      <Image
        accessibilityLabel="The delivery photo, full size"
        source={{ uri: photo.uri }}
        resizeMode="contain"
        style={styles.fullImage}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close photo"
        onPress={onClose}
        style={({ pressed }) => [styles.closePhoto, pressed && styles.pressed]}
      >
        <Text style={styles.closePhotoText}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: "hidden",
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    // emerald-700: el blanco del texto pasa 4.5:1 solo sobre este verde.
    backgroundColor: semantic.success.text,
  },
  checkBadge: {
    width: TOUCH_TARGET_MIN - spacing.md,
    height: TOUCH_TARGET_MIN - spacing.md,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    backgroundColor: "rgba(255, 255, 255, 0.20)",
  },
  headerText: { flex: 1 },
  headerTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
  headerAddress: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.onPrimary,
  },
  rows: { gap: spacing.md, padding: spacing.lg },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  rowLabel: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  rowValue: {
    flexShrink: 1,
    textAlign: "right",
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  section: { gap: spacing.md },
  sectionTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  proofRow: { flexDirection: "row", gap: spacing.md },
  proofCard: {
    flex: 1,
    overflow: "hidden",
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  thumb: { width: "100%", height: THUMB_HEIGHT },
  signatureThumb: { backgroundColor: colors.surface },
  caption: {
    padding: spacing.sm,
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  earnings: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: semantic.success.accent,
    backgroundColor: semantic.success.background,
  },
  earningsLabel: {
    flexShrink: 1,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.success.text,
  },
  earningsValue: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: semantic.success.text,
  },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "center",
    backgroundColor: colors.text,
  },
  fullImage: { flex: 1 },
  closePhoto: {
    minWidth: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    margin: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  closePhotoText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  pressed: { opacity: 0.6 },
});
