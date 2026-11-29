import { formatAuPhone } from "./phone";

describe("formatAuPhone", () => {
  it("formats a raw mobile as +61 4NN NNN NNN", () => {
    expect(formatAuPhone("+61400777888")).toBe("+61 400 777 888");
  });

  it("formats a raw landline as +61 N NNNN NNNN", () => {
    expect(formatAuPhone("+61390001234")).toBe("+61 3 9000 1234");
  });

  it("formats a local mobile as 04NN NNN NNN", () => {
    expect(formatAuPhone("0412555901")).toBe("0412 555 901");
  });

  it("formats a local landline as 0N NNNN NNNN", () => {
    expect(formatAuPhone("0390001234")).toBe("03 9000 1234");
  });

  it("keeps a phone that is already formatted", () => {
    expect(formatAuPhone("+61 412 555 102")).toBe("+61 412 555 102");
    expect(formatAuPhone("+61 3 9000 1234")).toBe("+61 3 9000 1234");
    expect(formatAuPhone("0412 555 901")).toBe("0412 555 901");
  });

  it.each(["+14155550123", "+6140077", "041255", "n/a", ""])(
    "returns %p as it is when it does not fit",
    (value) => {
      expect(formatAuPhone(value)).toBe(value);
    },
  );
});
