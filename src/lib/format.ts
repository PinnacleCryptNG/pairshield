const money = (digits: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/** $1,234.56 — always a dollar sign and a fixed number of places. */
export function formatUsd(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  return money(digits).format(n);
}

/** +$1,234.56 or −$1,234.56, with a real minus so columns line up. */
export function formatSignedUsd(n: number, digits = 2): string {
  if (!Number.isFinite(n) || Object.is(n, -0)) return formatUsd(0, digits);
  const body = money(digits).format(Math.abs(n));
  if (n > 0) return `+${body}`;
  if (n < 0) return `−${body}`;
  return body;
}

/** +3.8% or −3.8%. */
export function formatPct(n: number, digits = 1): string {
  if (!Number.isFinite(n) || Object.is(n, -0)) return `${(0).toFixed(digits)}%`;
  const body = `${Math.abs(n).toFixed(digits)}%`;
  if (n > 0) return `+${body}`;
  if (n < 0) return `−${body}`;
  return body;
}

/** Implied price in cents, matching the market list. */
export function formatCents(probability: number): string {
  if (!Number.isFinite(probability)) return '—';
  return `${(probability * 100).toFixed(0)}¢`;
}

export function pnlClass(n: number): string {
  if (n > 0) return 'num gain';
  if (n < 0) return 'num loss';
  return 'num';
}
