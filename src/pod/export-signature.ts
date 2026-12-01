import type Svg from "react-native-svg";

import type { Stroke } from "./strokes";

const EXPORT_TIMEOUT_MS = 5000;

export type ExportRequest = {
  svg: Svg | null;
  // La web no tiene `toDataURL` en el Svg: pinta los trazos en un canvas.
  strokes: Stroke[];
  width: number;
  height: number;
};

// El dibujo del pad como PNG en base64 (sin el prefijo `data:`). Rechaza si no
// hay dibujo que exportar o si el sistema no responde.
export function exportSignature({
  svg,
  width,
  height,
}: ExportRequest): Promise<string> {
  return new Promise((resolve, reject) => {
    if (svg === null) {
      reject(new Error("The signature pad is not on the screen"));
      return;
    }
    const timer = setTimeout(
      () => reject(new Error("The signature export did not answer")),
      EXPORT_TIMEOUT_MS,
    );
    svg.toDataURL(
      (base64) => {
        clearTimeout(timer);
        resolve(base64);
      },
      { width, height },
    );
  });
}
