import { Pressable, StyleSheet, View } from "react-native";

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
import { Text } from "@/ui/text";

import { ComplianceIcon, DOC_TYPE_ICONS } from "./icons";
import { DOC_TYPE_NAMES, type DocType } from "./types";

const ICON_SIZE = 20;
const TILE_SIZE = 44;

type MissingDocumentCardProps = {
  docType: DocType;
  onAdd: (docType: DocType) => void;
};

export function MissingDocumentCard({
  docType,
  onAdd,
}: MissingDocumentCardProps): React.JSX.Element {
  const name = DOC_TYPE_NAMES[docType];
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.tile}>
          <ComplianceIcon
            name={DOC_TYPE_ICONS[docType]}
            color={semantic.danger.text}
            size={ICON_SIZE}
          />
        </View>
        <Text style={styles.name}>{`${name} · Missing`}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        // Cada tarjeta tiene su botón: el nombre dice cuál es cuál.
        accessibilityLabel={`Add document: ${name}`}
        onPress={() => onAdd(docType)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <ComplianceIcon
          name="upload"
          color={colors.onPrimary}
          size={ICON_SIZE}
        />
        <Text style={styles.buttonText}>Add document</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: semantic.danger.accent,
    backgroundColor: colors.surface,
  },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.lg,
    backgroundColor: semantic.danger.background,
  },
  name: {
    flex: 1,
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.text,
  },
  button: {
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: TOUCH_TARGET_MIN,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xl,
    backgroundColor: palette.red700,
  },
  pressed: { opacity: 0.85 },
  buttonText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lead,
    color: colors.onPrimary,
  },
});
