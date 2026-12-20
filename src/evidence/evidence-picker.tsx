import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { FormButton } from "@/compliance/form-button";
import {
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";
import { Text } from "@/ui/text";
import { CameraRationale } from "@/uploads/camera-rationale";
import {
  chooseFile,
  pickFromGallery,
  takePhoto,
  type PickedFile,
  type PickResult,
} from "@/uploads/pick-file";

import { EVIDENCE_MAX_BYTES, EVIDENCE_MIME_TYPES } from "./constants";
import type { EvidenceFile } from "./types";

type Source = "camera" | "gallery";

const BYTES_PER_MB = 1_048_576;
const WRONG_TYPE_TEXT = "Use a JPEG, PNG, WebP, HEIC or PDF file.";
const TOO_LARGE_TEXT = `That file is larger than ${EVIDENCE_MAX_BYTES / BYTES_PER_MB} MB.`;
const FAILED_TEXT = "Could not add that file. Try again.";
const CAMERA_RATIONALE =
  "TruckConnect needs the camera to photograph the load. Your phone will ask you to allow it next.";
const DENIED_TEXT: Record<Source, string> = {
  camera:
    "Camera access is off. To take a photo, allow the camera for TruckConnect in your phone's Settings. You can also choose from the gallery or attach a document.",
  gallery:
    "Photo access is off. To choose from your gallery, allow photos for TruckConnect in your phone's Settings. You can also take a photo or attach a document.",
};

function validated(file: PickedFile): EvidenceFile | string {
  const mimeType = EVIDENCE_MIME_TYPES.find((type) => type === file.mimeType);
  if (mimeType === undefined) return WRONG_TYPE_TEXT;
  if (file.sizeBytes > EVIDENCE_MAX_BYTES) return TOO_LARGE_TEXT;
  return { uri: file.uri, mimeType, sizeBytes: file.sizeBytes };
}

// Cámara, galería o PDF: cada uno con su permiso explicado y su "negado".
export function EvidencePicker({
  onPick,
}: {
  onPick: (file: EvidenceFile) => Promise<void>;
}): React.JSX.Element {
  const [isExplaining, setIsExplaining] = useState(false);
  const [denied, setDenied] = useState<Source | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function receive(result: PickResult, source?: Source): Promise<void> {
    if (result.kind === "permission-denied") {
      setDenied(source ?? "gallery");
      return;
    }
    if (result.kind !== "picked") return;
    const file = validated(result.file);
    if (typeof file === "string") {
      setProblem(file);
      return;
    }
    await onPick(file);
  }

  async function pick(
    open: () => Promise<PickResult>,
    source?: Source,
  ): Promise<void> {
    setProblem(null);
    setDenied(null);
    try {
      await receive(await open(), source);
    } catch (error) {
      console.error("The file could not be added", error);
      setProblem(FAILED_TEXT);
    }
  }

  return (
    <View style={styles.picker}>
      {isExplaining ? (
        <CameraRationale
          text={CAMERA_RATIONALE}
          onContinue={() => {
            setIsExplaining(false);
            void pick(takePhoto, "camera");
          }}
          onCancel={() => setIsExplaining(false)}
        />
      ) : (
        <FormButton label="Take photo" onPress={() => setIsExplaining(true)} />
      )}
      <FormButton
        label="Choose from gallery"
        onPress={() => void pick(pickFromGallery, "gallery")}
      />
      <FormButton
        label="Attach document"
        onPress={() => void pick(() => chooseFile(["application/pdf"]))}
      />
      {denied !== null ? (
        <View style={styles.notice}>
          <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
            {DENIED_TEXT[denied]}
          </Text>
          <FormButton
            label="Open settings"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      ) : null}
      {problem !== null ? (
        <Text accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: spacing.sm },
  notice: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: semantic.warning.background,
  },
  noticeText: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
  problem: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
