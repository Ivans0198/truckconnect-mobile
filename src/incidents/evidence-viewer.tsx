import { useRef, useState } from "react";
import { Image, Modal, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import * as Linking from "expo-linking";

import {
  cameraColors,
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import type { IncidentEvidence } from "./types";

const PDF_MIME_TYPE = "application/pdf";
const THUMBNAIL_SIZE = 96;

type EvidenceViewerProps = {
  evidence: IncidentEvidence[];
  // Un enlace vencido se renueva volviendo a pedir el reporte.
  onRefreshLinks: () => void;
};

function isPdf(item: IncidentEvidence): boolean {
  return item.fileMimeType === PDF_MIME_TYPE;
}

export function EvidenceViewer({
  evidence,
  onRefreshLinks,
}: EvidenceViewerProps): React.JSX.Element {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const hasRefreshed = useRef(false);
  const photos = evidence.filter((item) => !isPdf(item));
  const pdfs = evidence.filter(isPdf);

  // Solo una vez: si el enlace nuevo también falla, otro pedido no lo arregla.
  function handlePhotoError(): void {
    if (hasRefreshed.current) return;
    hasRefreshed.current = true;
    onRefreshLinks();
  }

  const openPhoto = openIndex === null ? undefined : photos[openIndex];

  return (
    <View style={styles.container}>
      {photos.length > 0 && (
        <View style={styles.thumbnails}>
          {photos.map((photo, index) => (
            <Pressable
              key={photo.id}
              accessibilityRole="button"
              accessibilityLabel={`Open photo ${index + 1} of ${photos.length}`}
              onPress={() => setOpenIndex(index)}
              style={styles.thumbnailButton}
            >
              <Image
                accessibilityLabel={`Photo ${index + 1} of ${photos.length}`}
                source={{ uri: photo.downloadUrl }}
                onError={handlePhotoError}
                style={styles.thumbnail}
              />
            </Pressable>
          ))}
        </View>
      )}
      {pdfs.map((pdf, index) => (
        <Pressable
          key={pdf.id}
          accessibilityRole="button"
          accessibilityLabel={`Open PDF ${index + 1}`}
          onPress={() => void Linking.openURL(pdf.downloadUrl)}
          style={({ pressed }) => [styles.pdfRow, pressed && styles.pressed]}
        >
          <Text style={styles.pdfText}>PDF {index + 1}</Text>
          <Text style={styles.pdfAction}>Open</Text>
        </Pressable>
      ))}
      <Modal
        visible={openPhoto !== undefined}
        animationType="none"
        onRequestClose={() => setOpenIndex(null)}
      >
        <View style={styles.viewer}>
          {openPhoto && (
            <Image
              accessibilityLabel={`Photo ${(openIndex ?? 0) + 1} of ${photos.length}, full size`}
              source={{ uri: openPhoto.downloadUrl }}
              onError={handlePhotoError}
              resizeMode="contain"
              style={styles.fullSize}
            />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close photo"
            onPress={() => setOpenIndex(null)}
            style={styles.close}
          >
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  thumbnails: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  thumbnailButton: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: radius.xl,
    overflow: "hidden",
    backgroundColor: colors.border,
  },
  thumbnail: { width: "100%", height: "100%" },
  pdfRow: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.7 },
  pdfText: {
    color: colors.text,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
  },
  pdfAction: {
    color: colors.primary,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
  },
  viewer: {
    flex: 1,
    backgroundColor: cameraColors.background,
    justifyContent: "center",
  },
  fullSize: { flex: 1 },
  close: {
    position: "absolute",
    top: spacing.xl,
    right: spacing.lg,
    minWidth: TOUCH_TARGET_MIN,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  closeText: {
    color: colors.text,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
  },
});
