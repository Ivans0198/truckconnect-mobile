import {
  INCIDENT_DESCRIPTION_MAX,
  INCIDENT_DESCRIPTION_MIN,
  INCIDENT_EVIDENCE_MAX_BYTES,
  INCIDENT_EVIDENCE_MIME_TYPES,
  INCIDENT_MAX_EVIDENCE_FILES,
  INCIDENT_REASON_OTHER_MAX,
  INCIDENT_REASON_OTHER_MIN,
  INCIDENT_TITLE_MAX,
  INCIDENT_TITLE_MIN,
} from "./constants";
import type {
  EvidenceCheck,
  EvidenceFile,
  FormValidation,
  IncidentForm,
  IncidentFormField,
} from "./types";

type FieldErrors = Partial<Record<IncidentFormField, string>>;

function lengthError(
  label: string,
  value: string,
  min: number,
  max: number,
): string | null {
  if (value.length >= min && value.length <= max) return null;
  return `${label} must be ${min} to ${max} characters.`;
}

function collectErrors(
  form: IncidentForm,
  trimmed: { title: string; reasonOther: string; description: string },
): FieldErrors {
  const checks: [IncidentFormField, string | null][] = [
    [
      "title",
      lengthError(
        "Title",
        trimmed.title,
        INCIDENT_TITLE_MIN,
        INCIDENT_TITLE_MAX,
      ),
    ],
    ["reason", form.reason === null ? "Choose a reason." : null],
    [
      "reasonOther",
      form.reason === "OTHER"
        ? lengthError(
            "Other reason",
            trimmed.reasonOther,
            INCIDENT_REASON_OTHER_MIN,
            INCIDENT_REASON_OTHER_MAX,
          )
        : null,
    ],
    [
      "description",
      lengthError(
        "Description",
        trimmed.description,
        INCIDENT_DESCRIPTION_MIN,
        INCIDENT_DESCRIPTION_MAX,
      ),
    ],
  ];
  return Object.fromEntries(checks.filter(([, message]) => message !== null));
}

// El cuerpo nunca lleva driverId (lo pone el servidor) ni la evidencia (sube
// aparte), y solo lleva reasonOther con OTHER y orderId con una orden elegida.
export function validateIncidentForm(form: IncidentForm): FormValidation {
  const trimmed = {
    title: form.title.trim(),
    reasonOther: form.reasonOther.trim(),
    description: form.description.trim(),
  };
  const errors = collectErrors(form, trimmed);
  if (Object.keys(errors).length > 0 || form.reason === null) {
    return { kind: "invalid", errors };
  }
  return {
    kind: "valid",
    body: {
      title: trimmed.title,
      reason: form.reason,
      description: trimmed.description,
      ...(form.reason === "OTHER" ? { reasonOther: trimmed.reasonOther } : {}),
      ...(form.orderId !== null ? { orderId: form.orderId } : {}),
    },
  };
}

export function validateEvidenceFile(
  file: EvidenceFile,
  attachedCount: number,
): EvidenceCheck {
  if (attachedCount >= INCIDENT_MAX_EVIDENCE_FILES) {
    return { kind: "limit-reached" };
  }
  if (!INCIDENT_EVIDENCE_MIME_TYPES.includes(file.mimeType)) {
    return { kind: "wrong-type" };
  }
  if (file.sizeBytes > INCIDENT_EVIDENCE_MAX_BYTES) {
    return { kind: "too-large" };
  }
  return { kind: "ok" };
}
