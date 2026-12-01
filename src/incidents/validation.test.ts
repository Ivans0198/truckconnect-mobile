import {
  INCIDENT_DESCRIPTION_MAX,
  INCIDENT_DESCRIPTION_MIN,
  INCIDENT_EVIDENCE_MAX_BYTES,
  INCIDENT_MAX_EVIDENCE_FILES,
  INCIDENT_REASON_OTHER_MAX,
  INCIDENT_REASON_OTHER_MIN,
  INCIDENT_TITLE_MAX,
  INCIDENT_TITLE_MIN,
} from "./constants";
import type { EvidenceFile, IncidentForm } from "./types";
import { validateEvidenceFile, validateIncidentForm } from "./validation";

const validForm: IncidentForm = {
  title: "Flat tyre",
  reason: "VEHICLE_BREAKDOWN",
  reasonOther: "",
  description: "Rear left tyre blew out.",
  orderId: null,
  evidence: [],
};

const text = (length: number): string => "a".repeat(length);

function errorsOf(form: IncidentForm) {
  const result = validateIncidentForm(form);
  if (result.kind !== "invalid") throw new Error("expected invalid");
  return result.errors;
}

function bodyOf(form: IncidentForm) {
  const result = validateIncidentForm(form);
  if (result.kind !== "valid") throw new Error("expected valid");
  return result.body;
}

describe("validateIncidentForm", () => {
  it("trims the texts before building the body", () => {
    const body = bodyOf({
      ...validForm,
      title: "  Flat tyre  ",
      description: "  Rear left tyre blew out.\n",
    });

    expect(body.title).toBe("Flat tyre");
    expect(body.description).toBe("Rear left tyre blew out.");
  });

  it.each([
    [INCIDENT_TITLE_MIN - 1, false],
    [INCIDENT_TITLE_MIN, true],
    [INCIDENT_TITLE_MAX, true],
    [INCIDENT_TITLE_MAX + 1, false],
  ])("title of %i characters is valid: %s", (length, isValid) => {
    const result = validateIncidentForm({ ...validForm, title: text(length) });
    expect(result.kind === "valid").toBe(isValid);
  });

  it.each([
    [INCIDENT_DESCRIPTION_MIN - 1, false],
    [INCIDENT_DESCRIPTION_MIN, true],
    [INCIDENT_DESCRIPTION_MAX, true],
    [INCIDENT_DESCRIPTION_MAX + 1, false],
  ])("description of %i characters is valid: %s", (length, isValid) => {
    const result = validateIncidentForm({
      ...validForm,
      description: text(length),
    });
    expect(result.kind === "valid").toBe(isValid);
  });

  it("measures the length after trimming", () => {
    expect(
      errorsOf({ ...validForm, title: `  ${text(INCIDENT_TITLE_MIN - 1)}  ` }),
    ).toHaveProperty("title");
  });

  it("requires a reason", () => {
    expect(errorsOf({ ...validForm, reason: null })).toHaveProperty("reason");
  });

  it.each([
    [INCIDENT_REASON_OTHER_MIN - 1, false],
    [INCIDENT_REASON_OTHER_MIN, true],
    [INCIDENT_REASON_OTHER_MAX, true],
    [INCIDENT_REASON_OTHER_MAX + 1, false],
  ])("Other reason of %i characters is valid: %s", (length, isValid) => {
    const result = validateIncidentForm({
      ...validForm,
      reason: "OTHER",
      reasonOther: text(length),
    });
    expect(result.kind === "valid").toBe(isValid);
  });

  it.each(["", "     "])("rejects an empty Other reason (%j)", (value) => {
    expect(
      errorsOf({ ...validForm, reason: "OTHER", reasonOther: value }),
    ).toHaveProperty("reasonOther");
  });

  it("sends reasonOther trimmed with OTHER", () => {
    expect(
      bodyOf({ ...validForm, reason: "OTHER", reasonOther: "  Door jammed " })
        .reasonOther,
    ).toBe("Door jammed");
  });

  it("drops a leftover reasonOther when the reason is not OTHER", () => {
    const body = bodyOf({ ...validForm, reasonOther: "left from before" });
    expect(body).not.toHaveProperty("reasonOther");
  });

  it("does not validate reasonOther when the reason is not OTHER", () => {
    const result = validateIncidentForm({ ...validForm, reasonOther: "x" });
    expect(result.kind).toBe("valid");
  });

  it("omits orderId for 'No order'", () => {
    expect(bodyOf({ ...validForm, orderId: null })).not.toHaveProperty(
      "orderId",
    );
  });

  it("includes the orderId when an order is chosen", () => {
    expect(bodyOf({ ...validForm, orderId: "order-1" }).orderId).toBe(
      "order-1",
    );
  });

  it("never includes driverId", () => {
    expect(bodyOf({ ...validForm, orderId: "order-1" })).not.toHaveProperty(
      "driverId",
    );
  });

  it("reports every invalid field at once", () => {
    expect(
      Object.keys(
        errorsOf({ ...validForm, title: "", description: "", reason: null }),
      ),
    ).toEqual(expect.arrayContaining(["title", "description", "reason"]));
  });
});

describe("validateEvidenceFile", () => {
  const file: EvidenceFile = {
    uri: "file:///a.jpg",
    name: "a.jpg",
    mimeType: "image/jpeg",
    sizeBytes: 1000,
  };

  it("accepts a JPEG within the limits", () => {
    expect(validateEvidenceFile(file, 0)).toEqual({ kind: "ok" });
  });

  it.each(["image/png", "image/webp", "application/pdf"] as const)(
    "accepts %s",
    (mimeType) => {
      expect(validateEvidenceFile({ ...file, mimeType }, 0)).toEqual({
        kind: "ok",
      });
    },
  );

  it("rejects other types as wrong-type", () => {
    const gif = { ...file, mimeType: "image/gif" } as unknown as EvidenceFile;
    expect(validateEvidenceFile(gif, 0)).toEqual({ kind: "wrong-type" });
  });

  it("accepts exactly the maximum size", () => {
    expect(
      validateEvidenceFile(
        { ...file, sizeBytes: INCIDENT_EVIDENCE_MAX_BYTES },
        0,
      ),
    ).toEqual({ kind: "ok" });
  });

  it("rejects one byte over the maximum as too-large", () => {
    expect(
      validateEvidenceFile(
        { ...file, sizeBytes: INCIDENT_EVIDENCE_MAX_BYTES + 1 },
        0,
      ),
    ).toEqual({ kind: "too-large" });
  });

  it("accepts the fifth file", () => {
    expect(validateEvidenceFile(file, INCIDENT_MAX_EVIDENCE_FILES - 1)).toEqual(
      { kind: "ok" },
    );
  });

  it("rejects the sixth file as limit-reached", () => {
    expect(validateEvidenceFile(file, INCIDENT_MAX_EVIDENCE_FILES)).toEqual({
      kind: "limit-reached",
    });
  });
});
