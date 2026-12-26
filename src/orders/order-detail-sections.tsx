import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Path } from "react-native-svg";

import { formatAud } from "@/format/money";
import {
  colors,
  fontFamily,
  fontSize,
  palette,
  radius,
  semantic,
  spacing,
  TOUCH_TARGET_MIN,
} from "@/theme/tokens";

import {
  formatVolume,
  itemsOf,
  looseKgOf,
  palletCountOf,
  volumeOf,
} from "./cargo-lines";
import { openNavigation } from "./open-links";
import { formatWeight } from "./order-card";
import { pickupNoticeOf } from "./pickup-notice";
import type { PickupNotice } from "./pickup-notice";
import { StopDetails, stopWindowOf } from "./stop-details";
import type { Order } from "./types";

const CLOCK_PATH =
  "M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z";
const ICON_SIZE = 20;
const BADGE_SIZE = 32;
const RAIL_DOT = 12;
const RAIL_RING = 4;
const RAIL_LINE_WIDTH = 2;
const RAIL_LINE_MIN = 60;

type NoticeLook = {
  background: string;
  border: string;
  accent: string;
  title: string;
  detail: string;
};

const NOTICE_LOOKS: Record<PickupNotice["tone"], NoticeLook> = {
  upcoming: {
    background: palette.violet50,
    border: palette.violet200,
    accent: palette.violet500,
    title: palette.violet900,
    detail: palette.violet700,
  },
  open: {
    background: semantic.success.background,
    border: palette.emerald100,
    accent: semantic.success.accent,
    title: semantic.success.text,
    detail: semantic.success.text,
  },
  closed: {
    background: semantic.warning.background,
    border: palette.amber100,
    accent: semantic.warning.accent,
    title: semantic.warning.text,
    detail: semantic.warning.text,
  },
};

export function PickupBanner({
  order,
  now,
}: {
  order: Order;
  now: Date;
}): React.JSX.Element {
  const notice = pickupNoticeOf(order, now);
  const look = NOTICE_LOOKS[notice.tone];
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.banner,
        { backgroundColor: look.background, borderColor: look.border },
      ]}
    >
      <View style={[styles.badge, { backgroundColor: look.accent }]}>
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 20 20">
          <Path d={CLOCK_PATH} fill={colors.onPrimary} fillRule="evenodd" />
        </Svg>
      </View>
      <View style={styles.bannerText}>
        <Text style={[styles.bannerTitle, { color: look.title }]}>
          {notice.title}
        </Text>
        {notice.detail !== null ? (
          <Text style={[styles.bannerDetail, { color: look.detail }]}>
            {notice.detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function stopTitle(order: Order, stop: "pickup" | "delivery"): string {
  const name = stop === "pickup" ? "Pickup" : "Delivery";
  const window = stopWindowOf(order, stop);
  return window === null ? name : `${name} · ${window}`;
}

export function StopsCard({
  order,
  showNavigate = true,
}: {
  order: Order;
  // Una orden que ya terminó no se navega.
  showNavigate?: boolean;
}): React.JSX.Element {
  return (
    <View style={[styles.card, styles.stopsCard]}>
      <View style={styles.rail}>
        <View style={[styles.railDot, styles.pickupDot]} />
        <View style={styles.railLine} />
        <View style={[styles.railDot, styles.deliveryDot]} />
      </View>
      <View style={styles.stops}>
        <View style={styles.stop}>
          <Text style={[styles.stopTitle, styles.pickupTitle]}>
            {stopTitle(order, "pickup")}
          </Text>
          <StopDetails
            order={order}
            stop="pickup"
            showWindow={false}
            showTailLift={false}
            action={
              !showNavigate ? undefined : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    void openNavigation({
                      lat: order.pickupLat,
                      lng: order.pickupLng,
                    })
                  }
                  style={({ pressed }) => [
                    styles.link,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.linkText}>Navigate →</Text>
                </Pressable>
              )
            }
          />
        </View>
        <View style={styles.stop}>
          <Text style={[styles.stopTitle, styles.deliveryTitle]}>
            {stopTitle(order, "delivery")}
          </Text>
          <StopDetails
            order={order}
            stop="delivery"
            showWindow={false}
            showTailLift={false}
          />
        </View>
      </View>
    </View>
  );
}

const heightFormat = new Intl.NumberFormat("en-US");

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
    </View>
  );
}

function cargoTiles(order: Order): { label: string; value: string }[] {
  const tiles: { label: string; value: string }[] = [];
  const pallets = palletCountOf(order);
  if (pallets > 0) {
    tiles.push({ label: "Pallets", value: String(pallets) });
    tiles.push({ label: "Spaces", value: String(order.totalSpaces) });
  }
  const volume = volumeOf(order);
  if (volume > 0) tiles.push({ label: "Volume", value: formatVolume(volume) });
  const items = itemsOf(order);
  if (items > 0) tiles.push({ label: "Items", value: String(items) });
  const looseKg = looseKgOf(order);
  if (looseKg > 0) {
    tiles.push({ label: "Loose cargo", value: formatWeight(looseKg) });
  }
  return tiles;
}

export function CargoCard({ order }: { order: Order }): React.JSX.Element {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Cargo</Text>
      <View style={styles.tiles}>
        {cargoTiles(order).map((tile) => (
          <Tile key={tile.label} label={tile.label} value={tile.value} />
        ))}
        <Tile label="Weight" value={formatWeight(order.totalWeightKg)} />
        <Tile
          label="Max height"
          value={`${heightFormat.format(order.maxHeightM)} m`}
        />
      </View>
      <View style={styles.description}>
        <Text style={styles.tileLabel}>Description</Text>
        <Text style={styles.text}>{order.description}</Text>
      </View>
      {order.requiresTailLift ? (
        <View style={styles.tailLift}>
          <Text style={styles.tailLiftText}>Tail-lift required</Text>
        </View>
      ) : null}
    </View>
  );
}

// El contrato no da el nombre del cliente al conductor: solo su referencia.
export function ClientCard({
  order,
}: {
  order: Order;
}): React.JSX.Element | null {
  const reference = order.externalReference;
  if (reference === null || reference === undefined) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Client</Text>
      <Text style={styles.text}>{`Ref: ${reference}`}</Text>
    </View>
  );
}

export function EarningsCard({ order }: { order: Order }): React.JSX.Element {
  return (
    <View style={styles.earnings}>
      <Text style={styles.earningsLabel}>Your earnings</Text>
      <Text style={styles.earningsValue}>
        {formatAud(order.driverPayoutCents)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  badge: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
  },
  bannerText: { flex: 1 },
  bannerTitle: { fontFamily: fontFamily.semibold, fontSize: fontSize.lead },
  bannerDetail: { fontFamily: fontFamily.regular, fontSize: fontSize.body },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  stopsCard: { flexDirection: "row" },
  rail: { alignItems: "center", paddingTop: spacing.xs },
  railDot: {
    width: RAIL_DOT,
    height: RAIL_DOT,
    borderRadius: radius.full,
    borderWidth: RAIL_RING,
  },
  pickupDot: {
    backgroundColor: semantic.success.accent,
    borderColor: palette.emerald100,
  },
  deliveryDot: {
    backgroundColor: semantic.danger.accent,
    borderColor: palette.red100,
  },
  railLine: {
    width: RAIL_LINE_WIDTH,
    flex: 1,
    minHeight: RAIL_LINE_MIN,
    marginVertical: spacing.xs,
    backgroundColor: colors.border,
  },
  stops: { flex: 1, gap: spacing.xl, paddingLeft: spacing.md },
  stop: { gap: spacing.xs },
  stopTitle: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.body,
    textTransform: "uppercase",
  },
  pickupTitle: { color: semantic.success.text },
  deliveryTitle: { color: semantic.danger.text },
  link: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: TOUCH_TARGET_MIN,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    borderRadius: radius.md,
  },
  pressed: { backgroundColor: semantic.info.background },
  linkText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.primary,
  },
  cardTitle: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
    textTransform: "uppercase",
  },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  tile: {
    flexGrow: 1,
    flexBasis: "40%",
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.background,
  },
  tileLabel: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  tileValue: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  description: { gap: spacing.xs },
  text: {
    fontFamily: fontFamily.regular,
    fontSize: fontSize.body,
    color: colors.text,
  },
  tailLift: {
    alignSelf: "flex-start",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: semantic.warning.background,
  },
  tailLiftText: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.warning.text,
  },
  earnings: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: palette.emerald100,
    backgroundColor: semantic.success.background,
  },
  earningsLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: semantic.success.text,
    textTransform: "uppercase",
  },
  earningsValue: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.title,
    color: semantic.success.text,
  },
});
