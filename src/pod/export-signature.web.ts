import { colors } from "@/theme/tokens";

import { SIGNATURE_STROKE_WIDTH } from "./constants";
import type { ExportRequest } from "./export-signature";

const PNG_PREFIX = "data:image/png;base64,";

// En Expo web los mismos trazos se pintan en un canvas fuera de pantalla.
export function exportSignature({
  strokes,
  width,
  height,
}: ExportRequest): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(Math.round(width), 1);
  canvas.height = Math.max(Math.round(height), 1);
  const context = canvas.getContext("2d");
  if (context === null) {
    return Promise.reject(new Error("The canvas is not available"));
  }
  context.fillStyle = colors.surface;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = colors.text;
  context.lineWidth = SIGNATURE_STROKE_WIDTH;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const [first, ...rest] of strokes) {
    if (first === undefined) continue;
    context.beginPath();
    context.moveTo(first.x, first.y);
    for (const point of rest.length === 0 ? [first] : rest) {
      context.lineTo(point.x, point.y);
    }
    context.stroke();
  }
  const url = canvas.toDataURL("image/png");
  return Promise.resolve(url.slice(PNG_PREFIX.length));
}
