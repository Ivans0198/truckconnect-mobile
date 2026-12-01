import { validateSignatureForm } from "./validation";

const VALID = {
  hasStrokes: true,
  receiverName: "Sarah Mitchell",
  receiverRole: "",
};

describe("validateSignatureForm", () => {
  it("has no errors with a signature, a valid name and no role", () => {
    expect(validateSignatureForm(VALID)).toEqual({
      signature: null,
      receiverName: null,
      receiverRole: null,
    });
  });

  it("asks for a signature when nothing was drawn", () => {
    expect(
      validateSignatureForm({ ...VALID, hasStrokes: false }).signature,
    ).toBe("empty");
  });

  it.each([
    ["", "too-short"],
    ["   ", "too-short"],
    ["A", "too-short"],
    ["  A  ", "too-short"],
    ["Al", null],
    ["  Al  ", null],
    ["a".repeat(120), null],
    [`  ${"a".repeat(120)}  `, null],
    ["a".repeat(121), "too-long"],
  ])("judges the name %j as %s", (receiverName, expected) => {
    expect(validateSignatureForm({ ...VALID, receiverName }).receiverName).toBe(
      expected,
    );
  });

  it.each([
    ["b".repeat(100), null],
    [`  ${"b".repeat(100)} `, null],
    ["b".repeat(101), "too-long"],
  ])("judges a role of %#", (receiverRole, expected) => {
    expect(validateSignatureForm({ ...VALID, receiverRole }).receiverRole).toBe(
      expected,
    );
  });
});
