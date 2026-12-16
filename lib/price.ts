/** Turns "£1,320", "€1,750", "1750 EUR", "$97.50" into an amount and currency. */
export function parsePrice(raw: string | null | undefined): { amount: number; currency: string | null } | null {
  if (!raw) return null;
  const s = raw.replace(/\s+/g, " ").trim();
  const num = s.replace(/,(?=\d{3}\b)/g, "").match(/\d+(?:[.,]\d{1,2})?/);
  if (!num) return null;
  const amount = Number(num[0].replace(",", "."));
  if (!isFinite(amount)) return null;
  const code = s.match(/\b(USD|GBP|EUR|AUD|CAD|JPY|CHF|SEK|DKK|NOK|NZD|HKD|SGD|AED|MXN)\b/i)?.[1]?.toUpperCase();
  let currency: string | null = code ?? null;
  if (!currency) {
    if (/A\$|AU\$/i.test(s)) currency = "AUD";
    else if (/C\$|CA\$/i.test(s)) currency = "CAD";
    else if (/NZ\$/i.test(s)) currency = "NZD";
    else if (/£/.test(s)) currency = "GBP";
    else if (/€/.test(s)) currency = "EUR";
    else if (/¥/.test(s)) currency = "JPY";
    else if (/\$/.test(s)) currency = "USD";
  }
  return { amount, currency };
}

/** Rates are units of each currency per 1 US dollar. */
export type Rates = Record<string, number>;

/** Price in US dollars, or null if it can't be worked out. */
export function usdValue(raw: string | null | undefined, rates: Rates | null): number | null {
  const p = parsePrice(raw);
  if (!p) return null;
  if (!p.currency || p.currency === "USD") return p.amount;
  const rate = rates?.[p.currency];
  return rate ? p.amount / rate : null;
}

const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** "£1,320" -> "$1,676"; anything it can't convert is shown as it was. */
export function usdLabel(raw: string | null | undefined, rates: Rates | null): string | null {
  if (!raw) return null;
  const v = usdValue(raw, rates);
  return v === null ? raw : fmt.format(Math.round(v));
}
