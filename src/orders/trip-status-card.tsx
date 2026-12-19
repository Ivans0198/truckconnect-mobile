import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";

import { formatCountdown, formatMelbourneTime } from "@/format/time";
import {
  colors,
  fontFamily,
  fontSize,
  palette,
  radius,
  spacing,
} from "@/theme/tokens";

import type { StopName } from "./lifecycle";
import type { Eta } from "./types";

type TripStatusCardProps = {
  statusLabel: string;
  destination: string;
  // La parada en la que ya está; null mientras va de camino.
  siteStop: StopName | null;
  // null: el back no tiene ETA (la orden va a una parada sin seguimiento).
  eta: Eta | null;
};

const KM_DECIMALS = 1;

// La tarjeta azul del mockup 03. Todo va en una región viva: el estado y el
// ETA cambian sin que el conductor toque nada.
export function TripStatusCard({
  statusLabel,
  destination,
  siteStop,
  eta,
}: TripStatusCardProps): React.JSX.Element {
  return (
    <View
      testID="trip-status-card"
      accessibilityLiveRegion="polite"
      style={styles.card}
    >
      <Text style={styles.status}>{statusLabel}</Text>
      {siteStop !== null && (
        <Text style={styles.site}>{`At the ${siteStop} site`}</Text>
      )}
      {eta !== null && (
        <Text style={styles.minutes}>{formatCountdown(eta.etaMinutes)}</Text>
      )}
      <Text style={styles.destination}>
        {siteStop === null ? `to ${destination}` : destination}
      </Text>
      {eta !== null && (
        <View style={styles.facts}>
          <Text style={styles.fact}>
            {`${eta.distanceRemainingKm.toFixed(KM_DECIMALS)} km left`}
          </Text>
          <Text
            style={styles.fact}
          >{`ETA ${formatMelbourneTime(eta.etaAt)}`}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.xs,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.primary,
  },
  status: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    color: colors.onPrimary,
    textTransform: "uppercase",
  },
  minutes: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.display,
    color: colors.onPrimary,
  },
  site: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: colors.onPrimary,
  },
  destination: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.onPrimary,
  },
  facts: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: palette.blue200,
  },
  fact: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.body,
    color: colors.onPrimary,
  },
});
