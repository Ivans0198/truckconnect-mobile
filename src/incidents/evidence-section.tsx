import { useState } from "react";
import { Image, Linking, Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { FormButton } from "@/compliance/form-button";
import { CameraRationale } from "@/uploads/camera-rationale";
import {
  chooseFile,
  takePhoto,
  type PickedFile,
  type PickResult,
} from "@/uploads/pick-file";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import {
  INCIDENT_EVIDENCE_MAX_BYTES,
  INCIDENT_EVIDENCE_MIME_TYPES,
  INCIDENT_MAX_EVIDENCE_FILES,
} from "./constants";
import { FormSection } from "./form-section";
import type { EvidenceFile, EvidenceMimeType } from "./types";
import { validateEvidenceFile } from "./validation";

type CameraState = "idle" | "explaining" | "denied";

const BYTES_PER_MB = 1_048_576;
const THUMBNAIL_SIZE = 72;
const LIMIT_TEXT = `Maximum ${INCIDENT_MAX_EVIDENCE_FILES} files`;
const WRONG_TYPE_TEXT = "Use a JPEG, PNG, WebP or PDF file.";
const TOO_LARGE_TEXT = `That file is larger than ${INCIDENT_EVIDENCE_MAX_BYTES / BYTES_PER_MB} MB.`;
const PICKER_FAILED_TEXT =
  "Could not open that. Try again or choose a file instead.";
const CAMERA_RATIONALE =
  "TruckConnect needs the camera to photograph the problem. Your phone will ask you to allow it next.";
const CAMERA_DENIED_TEXT =
  "Camera access is off. To take a photo, allow the camera for TruckConnect in your phone's Settings. You can also choose a file instead.";

function isEvidenceMimeType(value: string): value is EvidenceMimeType {
  return INCIDENT_EVIDENCE_MIME_TYPES.some((type) => type === value);
}

// Por qué no se agregó el archivo, en palabras del conductor; null si entra.
function rejectionOf(file: PickedFile, attachedCount: number): string | null {
  if (!isEvidenceMimeType(file.mimeType)) return WRONG_TYPE_TEXT;
  const check = validateEvidenceFile(
    { ...file, mimeType: file.mimeType },
    attachedCount,
  );
  switch (check.kind) {
    case "ok":
      return null;
    case "wrong-type":
      return WRONG_TYPE_TEXT;
    case "too-large":
      return TOO_LARGE_TEXT;
    case "limit-reached":
      return LIMIT_TEXT;
  }
}

type EvidenceSectionProps = {
  evidence: readonly EvidenceFile[];
  onAdd: (file: EvidenceFile) => void;
  onRemove: (index: number) => void;
};

export function EvidenceSection({
  evidence,
  onAdd,
  onRemove,
}: EvidenceSectionProps): React.JSX.Element {
  const [camera, setCamera] = useState<CameraState>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const isFull = evidence.length >= INCIDENT_MAX_EVIDENCE_FILES;

  const receive = (result: PickResult): void => {
    if (result.kind === "permission-denied") {
      setCamera("denied");
      return;
    }
    if (result.kind !== "picked") return;
    const reason = rejectionOf(result.file, evidence.length);
    if (reason !== null) {
      setProblem(reason);
      return;
    }
    if (isEvidenceMimeType(result.file.mimeType)) {
      onAdd({ ...result.file, mimeType: result.file.mimeType });
    }
  };

  const pick = async (open: () => Promise<PickResult>): Promise<void> => {
    setProblem(null);
    try {
      receive(await open());
    } catch (error) {
      console.error("The evidence picker failed", error);
      setProblem(PICKER_FAILED_TEXT);
    }
  };

  return (
    <FormSection label="Evidence">
      <Text accessibilityLiveRegion="polite" style={styles.count}>
        {`${evidence.length} of ${INCIDENT_MAX_EVIDENCE_FILES}`}
      </Text>
      {evidence.map((file, index) => (
        <Thumbnail
          key={`${index}-${file.uri}`}
          file={file}
          onRemove={() => onRemove(index)}
        />
      ))}
      {camera === "explaining" ? (
        <CameraRationale
          text={CAMERA_RATIONALE}
          onContinue={() => {
            setCamera("idle");
            void pick(takePhoto);
          }}
          onCancel={() => setCamera("idle")}
        />
      ) : (
        <FormButton
          label="Take photo"
          isDisabled={isFull}
          onPress={() => setCamera("explaining")}
        />
      )}
      {camera === "denied" ? (
        <View style={styles.notice}>
          <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
            {CAMERA_DENIED_TEXT}
          </Text>
          <FormButton
            label="Open settings"
            onPress={() => void Linking.openSettings()}
          />
        </View>
      ) : null}
      <FormButton
        label="Choose file"
        isDisabled={isFull}
        onPress={() =>
          void pick(() => chooseFile(INCIDENT_EVIDENCE_MIME_TYPES))
        }
      />
      {isFull ? <Text style={styles.limit}>{LIMIT_TEXT}</Text> : null}
      {problem !== null && !isFull ? (
        <Text accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
    </FormSection>
  );
}

function Thumbnail({
  file,
  onRemove,
}: {
  file: EvidenceFile;
  onRemove: () => void;
}): React.JSX.Element {
  const isPdf = file.mimeType === "application/pdf";
  return (
    <View style={styles.thumbnail}>
      {isPdf ? (
        <View accessibilityLabel="PDF file" style={styles.pdfIcon}>
          <Text style={styles.pdfText}>PDF</Text>
        </View>
      ) : (
        <Image
          accessibilityLabel={`Preview of ${file.name}`}
          source={{ uri: file.uri }}
          style={styles.picture}
        />
      )}
      <Text numberOfLines={1} ellipsizeMode="middle" style={styles.fileName}>
        {file.name}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${file.name}`}
        onPress={onRemove}
        style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
      >
        <Text style={styles.removeText}>✕</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  count: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  thumbnail: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingLeft: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  picture: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: radius.lg,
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
  fileName: {
    flex: 1,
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
  limit: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  problem: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
});
