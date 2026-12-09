import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { Text } from "@/ui/text";
import Svg, { Line, Path } from "react-native-svg";

import {
  colors,
  fontFamily,
  fontSize,
  radius,
  spacing,
  semantic,
  decorative,
} from "@/theme/tokens";

import type { Order } from "./types";

type Coordinates = { lat: number; lng: number };
type Point = { x: number; y: number };
type Box = { width: number; height: number; margin: number };

// El esquema se dibuja en una caja de 360×176 que se estira al ancho de la
// pantalla; abajo queda libre la franja del cartel de distancia.
const SCHEME_WIDTH = 360;
const SCHEME_HEIGHT = 176;
const DRAWING_HEIGHT = 100;
const DRAWING_MARGIN = 24;
const GRID_STEP = 28;
const MARKER_SIZE = 32;
const MARKER_DOT = 8;
const MARKER_BORDER = 2;
const LINE_WIDTH = 3;
const GRID_OPACITY = 0.05;
const PERCENT = 100;

// Pickup y entrega dentro de la caja, con margen, norte arriba. Cada eje se
// estira por separado: es un esquema, no un mapa. Con las dos coordenadas
// iguales en un eje no hay nada que estirar y los puntos van al centro.
export function projectRoute(
  pickup: Coordinates,
  delivery: Coordinates,
  { width, height, margin }: Box,
): { pickup: Point; delivery: Point } {
  const minLng = Math.min(pickup.lng, delivery.lng);
  const maxLng = Math.max(pickup.lng, delivery.lng);
  const minLat = Math.min(pickup.lat, delivery.lat);
  const maxLat = Math.max(pickup.lat, delivery.lat);
  const lngSpan = maxLng - minLng;
  const latSpan = maxLat - minLat;
  const place = ({ lat, lng }: Coordinates): Point => ({
    x:
      lngSpan === 0
        ? width / 2
        : margin + ((lng - minLng) / lngSpan) * (width - 2 * margin),
    y:
      latSpan === 0
        ? height / 2
        : margin + ((maxLat - lat) / latSpan) * (height - 2 * margin),
  });
  return { pickup: place(pickup), delivery: place(delivery) };
}

const gridLines = (extent: number): number[] =>
  Array.from({ length: Math.floor(extent / GRID_STEP) }, (_, index) => {
    return (index + 1) * GRID_STEP;
  });

type MarkerProps = { point: Point; color: string };

function Marker({ point, color }: MarkerProps): React.JSX.Element {
  return (
    <View
      style={[
        styles.marker,
        {
          left: `${(point.x / SCHEME_WIDTH) * PERCENT}%`,
          top: `${(point.y / SCHEME_HEIGHT) * PERCENT}%`,
          borderColor: color,
        },
      ]}
    >
      <View style={[styles.markerDot, { backgroundColor: color }]} />
    </View>
  );
}

type RoutePreviewProps = { order: Order };

// La vista previa del mockup 11: grilla, la línea entre las dos paradas y un
// marcador en cada una. "Total distance" solo si la orden trae la distancia.
export function RoutePreview({ order }: RoutePreviewProps): React.JSX.Element {
  const { pickup, delivery } = projectRoute(
    { lat: order.pickupLat, lng: order.pickupLng },
    { lat: order.deliveryLat, lng: order.deliveryLng },
    { width: SCHEME_WIDTH, height: DRAWING_HEIGHT, margin: DRAWING_MARGIN },
  );
  const distance = order.estimatedDistanceKm;
  return (
    <View style={styles.frame}>
      <LinearGradient
        colors={[colors.primaryTint, semantic.success.background]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        accessibilityRole="image"
        accessibilityLabel="Route preview"
        style={StyleSheet.absoluteFill}
      >
        <Svg
          style={StyleSheet.absoluteFill}
          viewBox={`0 0 ${SCHEME_WIDTH} ${SCHEME_HEIGHT}`}
          preserveAspectRatio="none"
        >
          {gridLines(SCHEME_WIDTH).map((x) => (
            <Line
              key={`x${x}`}
              x1={x}
              x2={x}
              y1={0}
              y2={SCHEME_HEIGHT}
              stroke={colors.text}
              strokeOpacity={GRID_OPACITY}
            />
          ))}
          {gridLines(SCHEME_HEIGHT).map((y) => (
            <Line
              key={`y${y}`}
              x1={0}
              x2={SCHEME_WIDTH}
              y1={y}
              y2={y}
              stroke={colors.text}
              strokeOpacity={GRID_OPACITY}
            />
          ))}
          <Path
            d={`M ${pickup.x},${pickup.y} L ${delivery.x},${delivery.y}`}
            stroke={decorative.routeLine}
            strokeWidth={LINE_WIDTH}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
        <Marker point={pickup} color={semantic.success.accent} />
        <Marker point={delivery} color={semantic.danger.accent} />
      </View>
      {distance !== null && distance !== undefined ? (
        <View style={styles.distance}>
          <Text style={styles.distanceLabel}>Total distance</Text>
          <Text style={styles.distanceValue}>{`${distance} km`}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    height: SCHEME_HEIGHT,
    overflow: "hidden",
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  marker: {
    position: "absolute",
    width: MARKER_SIZE,
    height: MARKER_SIZE,
    marginLeft: -MARKER_SIZE / 2,
    marginTop: -MARKER_SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.full,
    borderWidth: MARKER_BORDER,
    backgroundColor: colors.surface,
  },
  markerDot: {
    width: MARKER_DOT,
    height: MARKER_DOT,
    borderRadius: radius.full,
  },
  distance: {
    position: "absolute",
    right: spacing.md,
    bottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  distanceLabel: {
    fontFamily: fontFamily.semibold,
    fontSize: fontSize.body,
    color: colors.textMuted,
  },
  distanceValue: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
});
