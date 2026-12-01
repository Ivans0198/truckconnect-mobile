import {
  RECEIVER_NAME_MAX,
  RECEIVER_NAME_MIN,
  RECEIVER_ROLE_MAX,
} from "./constants";

export type SignatureFormErrors = {
  signature: "empty" | null;
  receiverName: "too-short" | "too-long" | null;
  receiverRole: "too-long" | null;
};

type SignatureForm = {
  hasStrokes: boolean;
  receiverName: string;
  receiverRole: string;
};

function nameError(name: string): SignatureFormErrors["receiverName"] {
  const length = name.trim().length;
  if (length < RECEIVER_NAME_MIN) return "too-short";
  return length > RECEIVER_NAME_MAX ? "too-long" : null;
}

// El nombre y el rol se recortan antes de medir: los espacios del borde no
// cuentan, y el back tampoco los guarda.
export function validateSignatureForm({
  hasStrokes,
  receiverName,
  receiverRole,
}: SignatureForm): SignatureFormErrors {
  return {
    signature: hasStrokes ? null : "empty",
    receiverName: nameError(receiverName),
    receiverRole:
      receiverRole.trim().length > RECEIVER_ROLE_MAX ? "too-long" : null,
  };
}

export function hasFormErrors(errors: SignatureFormErrors): boolean {
  return (
    errors.signature !== null ||
    errors.receiverName !== null ||
    errors.receiverRole !== null
  );
}
