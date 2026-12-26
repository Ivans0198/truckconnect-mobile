import type { Order } from "./types";

export type CargoOrder = Pick<
  Order,
  "cargoLines" | "totalPallets" | "totalSpaces"
>;

type Unit = Order["cargoLines"][number]["unit"];

const quantityFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2,
});

// Una orden guardada en el caché del teléfono antes de las líneas de carga
// no trae `cargoLines`: se trata como sin líneas.
function linesOf(order: CargoOrder): CargoOrder["cargoLines"] {
  const lines: CargoOrder["cargoLines"] | undefined = order.cargoLines;
  return lines ?? [];
}

function totalOf(order: CargoOrder, unit: Unit): number {
  return linesOf(order)
    .filter((line) => line.unit === unit)
    .reduce((sum, line) => sum + line.quantity, 0);
}

function palletsOf(order: CargoOrder): number {
  const fromLines = totalOf(order, "PALLET");
  // Una orden sin líneas (datos viejos) sigue mostrando su total de pallets.
  return linesOf(order).length === 0 ? order.totalPallets : fromLines;
}

export function volumeOf(order: CargoOrder): number {
  return totalOf(order, "CUBIC_METRE");
}

export function itemsOf(order: CargoOrder): number {
  return totalOf(order, "ITEM");
}

// Los kg sueltos ya forman parte del peso total de la orden.
export function looseKgOf(order: CargoOrder): number {
  return totalOf(order, "KG");
}

export function palletCountOf(order: CargoOrder): number {
  return palletsOf(order);
}

// Espacios que ocupan los pallets; null cuando la orden no lleva pallets.
export function spacesOf(order: CargoOrder): number | null {
  return palletsOf(order) > 0 ? order.totalSpaces : null;
}

export function formatPallets(count: number): string {
  return `${quantityFormat.format(count)} ${count === 1 ? "pallet" : "pallets"}`;
}

export function formatVolume(m3: number): string {
  return `${quantityFormat.format(m3)} m³`;
}

export function formatItems(count: number): string {
  return `${quantityFormat.format(count)} ${count === 1 ? "item" : "items"}`;
}

// Solo las unidades que la orden lleva: nunca "0 pallets". Los kg no se
// repiten aquí; el peso total va aparte.
export function cargoParts(order: CargoOrder): string[] {
  const parts: string[] = [];
  const pallets = palletsOf(order);
  if (pallets > 0) parts.push(formatPallets(pallets));
  const volume = volumeOf(order);
  if (volume > 0) parts.push(formatVolume(volume));
  const items = itemsOf(order);
  if (items > 0) parts.push(formatItems(items));
  return parts;
}

export function cargoText(order: CargoOrder): string {
  const parts = cargoParts(order);
  return parts.length === 0 ? "Loose cargo" : parts.join(", ");
}
