import { shouldStartDevMocks } from "./should-start-dev-mocks";

const URLS = [undefined, "", "   ", "https://api.truckconnect.com.au"];

describe("shouldStartDevMocks", () => {
  it.each(URLS)("starts in a demo release with API URL %p", (apiUrl) => {
    expect(shouldStartDevMocks({ isDev: false, isDemo: true, apiUrl })).toBe(
      true,
    );
  });

  it.each(URLS)("never starts in a plain release with API URL %p", (apiUrl) => {
    expect(shouldStartDevMocks({ isDev: false, isDemo: false, apiUrl })).toBe(
      false,
    );
  });

  it.each(URLS)("starts in a demo dev build with API URL %p", (apiUrl) => {
    expect(shouldStartDevMocks({ isDev: true, isDemo: true, apiUrl })).toBe(
      true,
    );
  });

  it.each([
    { apiUrl: undefined, expected: true },
    { apiUrl: "", expected: true },
    { apiUrl: "   ", expected: true },
    { apiUrl: "https://api.truckconnect.com.au", expected: false },
  ])(
    "in dev without demo returns $expected for API URL $apiUrl",
    ({ apiUrl, expected }) => {
      expect(shouldStartDevMocks({ isDev: true, isDemo: false, apiUrl })).toBe(
        expected,
      );
    },
  );
});
