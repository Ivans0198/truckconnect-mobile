import { Linking } from "react-native";

type Coordinates = { lat: number; lng: number };

// En Android esa URL abre Google Maps o deja elegir Waze; en web abre Maps.
export function openNavigation({ lat, lng }: Coordinates): Promise<unknown> {
  return Linking.openURL(
    `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
  );
}

export function callContact(phone: string): Promise<unknown> {
  return Linking.openURL(`tel:${phone}`);
}
