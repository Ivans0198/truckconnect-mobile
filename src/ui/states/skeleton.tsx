import { StyleSheet, View } from "react-native";

import { colors, radius, spacing } from "@/theme/tokens";

type SkeletonProps = {
  label: string;
  // Alturas de cada bloque; tres filas por defecto.
  blocks?: readonly number[];
};

const DEFAULT_BLOCKS: readonly number[] = [60, 60, 60];

// Marcador de carga de una pantalla o sección: un solo `progressbar` con su
// etiqueta, para que el lector de pantalla diga qué se está cargando.
export function Skeleton({
  label,
  blocks = DEFAULT_BLOCKS,
}: SkeletonProps): React.JSX.Element {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={styles.box}
    >
      {blocks.map((height, index) => (
        <View
          key={index}
          testID="skeleton-block"
          style={[styles.block, { height }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md },
  block: {
    borderRadius: radius.card,
    backgroundColor: colors.surfaceMuted,
  },
});
