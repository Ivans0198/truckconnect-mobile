import { Modal, StyleSheet, View } from "react-native";

import { scrim, spacing } from "@/theme/tokens";

import {
  ConfirmDialogCard,
  type ConfirmDialogProps,
} from "./confirm-dialog-card";

// Modal de React Native y no Alert.alert: Alert no hace nada en
// react-native-web. En web lo sustituye confirm-dialog.web.tsx.
export function ConfirmDialog({
  visible,
  onCancel,
  ...card
}: ConfirmDialogProps): React.JSX.Element {
  return (
    <Modal
      transparent
      visible={visible}
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.scrim}>
        <ConfirmDialogCard onCancel={onCancel} {...card} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    justifyContent: "center",
    padding: spacing.xl,
    backgroundColor: scrim,
  },
});
