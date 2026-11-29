const CENTS_PER_DOLLAR = 100;

// Un solo formateador para toda la app (research R14).
const audFormat = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
});

// 33600 -> "$336.00".
export function formatAud(cents: number): string {
  return audFormat.format(cents / CENTS_PER_DOLLAR);
}
