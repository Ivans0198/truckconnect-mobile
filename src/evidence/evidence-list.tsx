import { Image, Pressable, StyleSheet, View } from "react-native";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";
import { LoadError } from "@/ui/states/load-error";
import { PendingSyncBadge } from "@/ui/states/pending-sync-badge";
import { Text } from "@/ui/text";

import type { EvidenceItem, EvidenceState } from "./use-evidence";

const THUMBNAIL_SIZE = 72;

// Las miniaturas de lo adjuntado, cada una con su "quitar".
export function EvidenceList({
  evidence,
}: {
  evidence: EvidenceState;
}): React.JSX.Element {
  const counts = { photo: 0, document: 0 };
  return (
    <>
      {evidence.failure !== null ? (
        <LoadError
          variant="section"
          subject="the files"
          failure={evidence.failure}
          onRetry={evidence.retry}
        />
      ) : null}
      {evidence.items.map((item) => {
        const kind = item.mimeType === "application/pdf" ? "document" : "photo";
        counts[kind] += 1;
        return (
          <Thumbnail
            key={item.key}
            item={item}
            name={`${kind} ${counts[kind]}`}
          />
        );
      })}
      {evidence.removeError !== null ? (
        <Text accessibilityLiveRegion="polite" style={styles.problem}>
          {evidence.removeError}
        </Text>
      ) : null}
    </>
  );
}

function capitalize(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

function Thumbnail({
  item,
  name,
}: {
  item: EvidenceItem;
  name: string;
}): React.JSX.Element {
  return (
    <View style={styles.thumbnail}>
      {item.mimeType === "application/pdf" ? (
        <View accessibilityLabel="PDF file" style={styles.pdfIcon}>
          <Text style={styles.pdfText}>PDF</Text>
        </View>
      ) : (
        <Image
          accessibilityLabel={`Preview of ${name}`}
          source={{ uri: item.uri }}
          style={styles.picture}
        />
      )}
      <View style={styles.details}>
        <Text style={styles.name}>{capitalize(name)}</Text>
        {item.isPending ? <PendingSyncBadge /> : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${name}`}
        onPress={item.remove}
        style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
      >
        <Text style={styles.removeText}>✕</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  thumbnail: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
  },
  picture: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
  },
  pdfIcon: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.lg,
    backgroundColor: semantic.danger.background,
  },
  pdfText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  details: { flex: 1, gap: spacing.xs },
  name: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  remove: {
    width: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.6 },
  removeText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  problem: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
