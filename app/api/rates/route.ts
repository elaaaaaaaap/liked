import { json } from "@/lib/server/http";

// Used if the rates service is down. Units per 1 USD.
const FALLBACK = { GBP: 0.79, EUR: 0.92, AUD: 1.52, CAD: 1.37, JPY: 150, CHF: 0.88, SEK: 10.5, DKK: 6.9, NOK: 10.8, NZD: 1.66, HKD: 7.8, SGD: 1.34, AED: 3.67, MXN: 18 };

/** Exchange rates from US dollars, refreshed twice a day (open.er-api.com, free). */
export async function GET() {
  try {
    const res = await fetch("https://open.er-api.com/v6/latest/USD", { next: { revalidate: 43200 }, signal: AbortSignal.timeout(6000) });
    const data = (await res.json()) as { rates?: Record<string, number> };
    if (data.rates?.GBP) {
      const r = json(data.rates);
      r.headers.set("Cache-Control", "public, max-age=3600");
      return r;
    }
  } catch {
    /* use fallback */
  }
  return json(FALLBACK);
}
