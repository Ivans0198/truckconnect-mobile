export const ARRIVAL_RADIUS_METERS_DEFAULT = 300;

// El mismo radio que ARRIVAL_RADIUS_METERS de la API: la demo amplía los dos.
export function parseArrivalRadius(value: string | undefined): number {
  if (value === undefined || value === "") {
    return ARRIVAL_RADIUS_METERS_DEFAULT;
  }
  const meters = Number(value);
  if (Number.isInteger(meters) && meters > 0) return meters;
  console.warn(
    `EXPO_PUBLIC_ARRIVAL_RADIUS_METERS is "${value}", which is not a positive whole number. Using ${ARRIVAL_RADIUS_METERS_DEFAULT} m.`,
  );
  return ARRIVAL_RADIUS_METERS_DEFAULT;
}

export const ARRIVAL_RADIUS_METERS = parseArrivalRadius(
  process.env.EXPO_PUBLIC_ARRIVAL_RADIUS_METERS,
);
