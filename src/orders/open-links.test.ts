import { Linking } from "react-native";

import { callContact, openNavigation } from "./open-links";

describe("open links", () => {
  let openURL: jest.SpyInstance;

  beforeEach(() => {
    openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("opens Google Maps directions to the stop coordinates", async () => {
    await openNavigation({ lat: -37.8, lng: 144.78 });
    expect(openURL).toHaveBeenCalledWith(
      "https://www.google.com/maps/dir/?api=1&destination=-37.8,144.78",
    );
  });

  it("opens the dialer with the contact phone", async () => {
    await callContact("+61390000001");
    expect(openURL).toHaveBeenCalledWith("tel:+61390000001");
  });
});
