// El back puede mandar un valor que los tipos generados no conocen: una
// etiqueta neutra evita mostrar `undefined` o lanzar al dibujar.
export function labelFor(
  labels: Readonly<Record<string, string>>,
  value: string,
  fallback: string,
): string {
  if (!Object.hasOwn(labels, value)) return fallback;
  return labels[value] ?? fallback;
}
