import {
  REJECT_OTHER,
  REJECT_REASON_MAX,
  REJECT_REASON_MIN,
  REJECT_REASONS,
  validateRejectReason,
} from "./reject-reasons";

describe("REJECT_REASONS", () => {
  it("lists the four preset reasons in the order the driver sees them", () => {
    expect(REJECT_REASONS).toEqual([
      "Not enough hours left",
      "Vehicle issue",
      "Can't make the pickup window",
      "Personal reason",
    ]);
  });

  it("keeps the limits of the contract", () => {
    expect(REJECT_REASON_MIN).toBe(3);
    expect(REJECT_REASON_MAX).toBe(500);
  });
});

describe("validateRejectReason", () => {
  it.each(REJECT_REASONS)("accepts the preset reason %s as is", (reason) => {
    expect(validateRejectReason({ choice: reason, otherText: "" })).toEqual({
      valid: true,
      reason,
    });
  });

  it("asks for a choice when none was made", () => {
    expect(validateRejectReason({ choice: null, otherText: "" })).toEqual({
      valid: false,
      problem: "no-choice",
    });
  });

  it("ignores the written text when a preset reason is chosen", () => {
    expect(
      validateRejectReason({ choice: "Vehicle issue", otherText: "x" }),
    ).toEqual({ valid: true, reason: "Vehicle issue" });
  });

  it("rejects Other with 2 characters", () => {
    expect(
      validateRejectReason({ choice: REJECT_OTHER, otherText: "ab" }),
    ).toEqual({ valid: false, problem: "too-short" });
  });

  it("accepts Other with exactly 3 characters", () => {
    expect(
      validateRejectReason({ choice: REJECT_OTHER, otherText: "abc" }),
    ).toEqual({ valid: true, reason: "abc" });
  });

  it("accepts Other with exactly 500 characters", () => {
    const text = "a".repeat(500);
    expect(
      validateRejectReason({ choice: REJECT_OTHER, otherText: text }),
    ).toEqual({ valid: true, reason: text });
  });

  it("rejects Other with 501 characters", () => {
    expect(
      validateRejectReason({
        choice: REJECT_OTHER,
        otherText: "a".repeat(501),
      }),
    ).toEqual({ valid: false, problem: "too-long" });
  });

  it("trims the text before counting and before sending it", () => {
    expect(
      validateRejectReason({ choice: REJECT_OTHER, otherText: "  ab  " }),
    ).toEqual({ valid: false, problem: "too-short" });
    expect(
      validateRejectReason({ choice: REJECT_OTHER, otherText: "  abc  " }),
    ).toEqual({ valid: true, reason: "abc" });
  });
});
