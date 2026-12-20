import type { PickResult } from "./pick-file";

// El selector que reemplaza a la galería, la cámara y los documentos del
// sistema en el build de e2e (index.js). Sin él se usan los del sistema.
export type PickerOverride = {
  photo: () => Promise<PickResult>;
  file: (types: readonly string[]) => Promise<PickResult>;
};

let override: PickerOverride | null = null;

export function setPickerOverride(next: PickerOverride | null): void {
  override = next;
}

export function pickerOverride(): PickerOverride | null {
  return override;
}
