import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { useActiveVehicles } from "@/profile/queries";
import { CameraRationale } from "@/uploads/camera-rationale";
import { chooseFile, takePhoto, type PickResult } from "@/uploads/pick-file";
import { DateField } from "@/ui/date-field";
import {
  colors,
  fontFamily,
  fontSize,
  radius,
  semantic,
  spacing,
} from "@/theme/tokens";

import {
  ALLOWED_MIME_TYPES,
  needsVehicle,
  toSubmission,
  validateDraft,
  type DocumentDraft,
  type DraftError,
  type PickedFile,
} from "./draft";
import { FormButton } from "./form-button";
import { submitFailureMessage, useSubmitDocument } from "./submit-document";
import { TypePicker } from "./type-picker";
import { VehicleSection } from "./vehicle-section";
import { DOC_TYPE_NAMES, type DocType } from "./types";

type DocumentFormProps = { initialType?: DocType };

type CameraState = "idle" | "explaining" | "denied";

const DRAFT_ERROR_MESSAGES: Record<DraftError, string> = {
  "missing-type": "Choose a document type.",
  "missing-vehicle": "Choose a vehicle.",
  "missing-file": "Add a photo or a file.",
  "missing-issue-date": "Select the issue date.",
  "missing-expiry-date": "Select the expiry date.",
  "expiry-not-after-issue": "The expiry date must be after the issue date.",
  "unsupported-file": "Use a PDF, JPEG or PNG file.",
};
const PICKER_FAILED_MESSAGE =
  "Could not open that. Try again or choose a file instead.";
const CAMERA_RATIONALE =
  "TruckConnect needs the camera to photograph your document. Your phone will ask you to allow it next.";
const PREVIEW_SIZE = 160;

export function DocumentForm({
  initialType,
}: DocumentFormProps): React.JSX.Element {
  const router = useRouter();
  const submitDocument = useSubmitDocument();
  const [draft, setDraft] = useState<DocumentDraft>({
    docType: initialType ?? null,
    issueDate: null,
    expiryDate: null,
    file: null,
    vehicleId: null,
  });
  const vehicles = useActiveVehicles();
  const [isChoosingType, setIsChoosingType] = useState(!initialType);
  const [camera, setCamera] = useState<CameraState>("idle");
  const [pickerError, setPickerError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);

  // Con un solo vehículo activo no se pregunta: se manda ese.
  const onlyVehicle = vehicles.data?.length === 1 ? vehicles.data[0] : null;
  const vehicleId = needsVehicle(draft.docType)
    ? (draft.vehicleId ?? onlyVehicle?.id ?? null)
    : null;
  const readyDraft: DocumentDraft = { ...draft, vehicleId };

  const errors = showErrors ? validateDraft(readyDraft) : [];
  const errorOf = (...kinds: DraftError[]): string | null => {
    const found = errors.find((error) => kinds.includes(error));
    return found ? DRAFT_ERROR_MESSAGES[found] : null;
  };

  const update = (changes: Partial<DocumentDraft>): void =>
    setDraft((current) => ({ ...current, ...changes }));

  const receive = (result: PickResult): void => {
    if (result.kind === "permission-denied") setCamera("denied");
    else if (result.kind === "picked") update({ file: result.file });
  };

  const pick = async (open: () => Promise<PickResult>): Promise<void> => {
    setPickerError(null);
    try {
      receive(await open());
    } catch {
      setPickerError(PICKER_FAILED_MESSAGE);
    }
  };

  const onTakePhoto = (): void => {
    setCamera("idle");
    void pick(takePhoto);
  };

  const send = (): void => {
    if (submitDocument.isPending) return;
    const submission = toSubmission(readyDraft);
    setShowErrors(true);
    if (!submission) return;
    submitDocument.mutate(submission, { onSuccess: () => router.back() });
  };

  const typeError = errorOf("missing-type");
  const vehicleError = errorOf("missing-vehicle");
  const fileError = errorOf("missing-file", "unsupported-file");
  const expiryError = errorOf("missing-expiry-date", "expiry-not-after-issue");
  const issueError = errorOf("missing-issue-date");

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} style={styles.scroll}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            Upload document
          </Text>
          <FormButton label="Close" onPress={() => router.back()} />
        </View>

        <Section label="Document type" error={typeError}>
          {isChoosingType ? (
            <TypePicker
              selected={draft.docType}
              onSelect={(docType) => {
                update({ docType });
                setIsChoosingType(false);
              }}
            />
          ) : (
            <View style={styles.chosen}>
              <Text style={styles.chosenName}>
                {draft.docType ? DOC_TYPE_NAMES[draft.docType] : ""}
              </Text>
              <FormButton
                label="Change type"
                onPress={() => setIsChoosingType(true)}
              />
            </View>
          )}
        </Section>

        {needsVehicle(draft.docType) ? (
          <VehicleSection
            vehicles={vehicles}
            selectedId={vehicleId}
            error={vehicleError}
            onSelect={(id) => update({ vehicleId: id })}
          />
        ) : null}

        <Section label="Document" error={fileError}>
          {draft.file ? <FilePreview file={draft.file} /> : null}
          {camera === "explaining" ? (
            <CameraRationale
              text={CAMERA_RATIONALE}
              onContinue={onTakePhoto}
              onCancel={() => setCamera("idle")}
            />
          ) : (
            <FormButton
              label="Take photo"
              onPress={() => setCamera("explaining")}
            />
          )}
          {camera === "denied" ? (
            <Text accessibilityLiveRegion="polite" style={styles.notice}>
              Camera access is off. To take a photo, allow the camera for
              TruckConnect in your phone&apos;s Settings. You can also choose a
              file instead.
            </Text>
          ) : null}
          <FormButton
            label="Choose file"
            onPress={() => void pick(() => chooseFile(ALLOWED_MIME_TYPES))}
          />
          {pickerError ? (
            <Text accessibilityLiveRegion="polite" style={styles.error}>
              {pickerError}
            </Text>
          ) : null}
        </Section>

        <Section label="Dates" error={null}>
          <DateField
            label="Issue date"
            value={draft.issueDate}
            hasError={issueError !== null}
            onChange={(issueDate) => update({ issueDate })}
          />
          {issueError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {issueError}
            </Text>
          ) : null}
          <DateField
            label="Expiry date"
            value={draft.expiryDate}
            hasError={expiryError !== null}
            onChange={(expiryDate) => update({ expiryDate })}
          />
          {expiryError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {expiryError}
            </Text>
          ) : null}
        </Section>
      </ScrollView>
      <View style={styles.footer}>
        {submitDocument.isError ? (
          <Text accessibilityLiveRegion="polite" style={styles.failure}>
            {submitFailureMessage(submitDocument.error)}
          </Text>
        ) : null}
        {submitDocument.isPending ? (
          <Text accessibilityLiveRegion="polite" style={styles.progress}>
            Uploading your document...
          </Text>
        ) : null}
        <FormButton
          label={submitDocument.isError ? "Try again" : "Submit"}
          variant="primary"
          isBusy={submitDocument.isPending}
          onPress={send}
        />
      </View>
    </View>
  );
}

type SectionProps = {
  label: string;
  error: string | null;
  children: React.ReactNode;
};

function Section({ label, error, children }: SectionProps): React.JSX.Element {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{label}</Text>
      {children}
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function FilePreview({ file }: { file: PickedFile }): React.JSX.Element {
  const isImage = file.mimeType.startsWith("image/");
  return (
    <View style={styles.preview}>
      {isImage ? (
        <Image
          accessibilityLabel="Photo preview"
          source={{ uri: file.uri }}
          style={styles.previewImage}
        />
      ) : null}
      <Text numberOfLines={1} ellipsizeMode="middle" style={styles.fileName}>
        {file.name}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  // El envío queda siempre a la vista, también con el formulario largo.
  footer: {
    gap: spacing.md,
    padding: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  failure: {
    padding: spacing.lg,
    borderRadius: radius.xl,
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
    backgroundColor: semantic.danger.background,
  },
  content: { gap: spacing.xl, padding: spacing.xl },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  title: {
    flexShrink: 1,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.text,
  },
  section: { gap: spacing.md },
  sectionLabel: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  chosen: { gap: spacing.md },
  chosenName: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  preview: {
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  previewImage: {
    width: PREVIEW_SIZE,
    height: PREVIEW_SIZE,
    borderRadius: radius.lg,
  },
  fileName: {
    alignSelf: "stretch",
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.text,
  },
  notice: {
    padding: spacing.lg,
    borderRadius: radius.xl,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: semantic.warning.text,
    backgroundColor: semantic.warning.background,
  },
  error: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.danger.text,
  },
  progress: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.info.text,
  },
});
