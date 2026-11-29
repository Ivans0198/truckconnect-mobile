import { useEffect, useRef, type ComponentRef } from "react";
import { createPortal } from "react-dom";
import { StyleSheet, View } from "react-native";

import { scrim, spacing } from "@/theme/tokens";

import {
  ConfirmDialogCard,
  type ConfirmDialogProps,
} from "./confirm-dialog-card";

const FOCUSABLE = "button, [href], input, [tabindex]:not([tabindex='-1'])";
const OVERLAY_Z_INDEX = 9999;

// Sin el Modal de react-native-web: su contenedor lleva aria-modal sin
// role="dialog" mientras se monta y mientras se desvanece, y axe lo marca
// como aria-allowed-attr. Aquí el único nodo con aria-modal es la tarjeta,
// que sí tiene el rol. Se conserva lo que el Modal daba: Escape cancela y el
// foco queda dentro del diálogo.
export function ConfirmDialog({
  visible,
  onCancel,
  ...card
}: ConfirmDialogProps): React.ReactPortal | null {
  const overlayRef = useRef<ComponentRef<typeof View>>(null);
  // Los llamadores pasan un onCancel nuevo en cada render; si el efecto de
  // foco dependiera de él, un refetch del padre le quitaría el foco al botón.
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!visible) return;
    const overlay = overlayRef.current as unknown as HTMLElement | null;
    if (!overlay) return;
    const opener = document.activeElement as HTMLElement | null;
    const focusables = () =>
      Array.from(overlay.querySelectorAll<HTMLElement>(FOCUSABLE));
    focusables()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCancelRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (!overlay.contains(document.activeElement)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      opener?.focus();
    };
  }, [visible]);

  if (!visible) return null;
  // En el body, como el Modal: así el scrim cubre también la barra de tabs.
  return createPortal(
    <View ref={overlayRef} style={styles.overlay}>
      <ConfirmDialogCard onCancel={onCancel} {...card} />
    </View>,
    document.body,
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "fixed" as "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: OVERLAY_Z_INDEX,
    justifyContent: "center",
    padding: spacing.xl,
    backgroundColor: scrim,
  },
});
