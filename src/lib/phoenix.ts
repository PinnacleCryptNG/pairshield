import { PhoenixHttpClient } from '@ellipsis-labs/rise';

const PHOENIX_API: string =
  import.meta.env.VITE_PHOENIX_API_URL || 'https://perp-api.phoenix.trade';

const REQUEST_TIMEOUT_MS = 6000;

export const PERP_SYMBOLS = ['NVDA-PERP', 'ANTHROPIC-PERP', 'SOL-PERP', 'GOLD-PERP'] as const;
export type PerpSymbol = (typeof PERP_SYMBOLS)[number];

export interface PerpQuote {
  symbol: PerpSymbol;
  name: string;
  category: 'Equity' | 'Pre-IPO' | 'Macro' | 'Crypto';
  markPrice: number;
  maxLeverage: number;
  openInterestBase?: number;
  volume24hUsd?: number;
  fundingRate8h?: number;
  orderbookMid?: number;
  source: 'live' | 'fallback';
}

/** Used when the Phoenix API is unreachable (CORS, rate limit, offline). Clearly marked in the UI. */
export const FALLBACK_PERP_QUOTES: Record<PerpSymbol, PerpQuote> = {
  'NVDA-PERP': { symbol: 'NVDA-PERP', name: 'NVIDIA Perp', category: 'Equity', markPrice: 142.5, maxLeverage: 10, source: 'fallback' },
  'ANTHROPIC-PERP': { symbol: 'ANTHROPIC-PERP', name: 'Anthropic Pre-IPO Perp', category: 'Pre-IPO', markPrice: 61.8, maxLeverage: 5, source: 'fallback' },
  'SOL-PERP': { symbol: 'SOL-PERP', name: 'Solana Perp', category: 'Crypto', markPrice: 218.4, maxLeverage: 20, source: 'fallback' },
  'GOLD-PERP': { symbol: 'GOLD-PERP', name: 'Gold Perp', category: 'Macro', markPrice: 2685, maxLeverage: 20, source: 'fallback' },
};

/** Phoenix route metadata shown in the UI. Execution is routed through Phoenix Flight. */
export const PHOENIX_ROUTE = {
  venue: 'Phoenix Perps',
  router: 'Phoenix Flight (via @ellipsis-labs/rise)',
  network: 'Solana devnet',
  note: 'Perp leg is committed on-chain as a paired intent. Live perp fills need a Phoenix trader account.',
} as const;

const baseSymbol = (s: string): string => s.toUpperCase().replace(/-PERP$/, '');

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Phoenix request timed out')), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

/** Live mark, 24h volume, open interest and funding for every PairShield perp. */
export async function fetchPerpQuotes(): Promise<Record<PerpSymbol, PerpQuote>> {
  const result: Record<PerpSymbol, PerpQuote> = { ...FALLBACK_PERP_QUOTES };
  try {
    const client = new PhoenixHttpClient({ apiUrl: PHOENIX_API });
    const { markets } = await withTimeout(client.markets().getLatestMarketsStats(), REQUEST_TIMEOUT_MS);

    for (const symbol of PERP_SYMBOLS) {
      const match = markets.find((m) => baseSymbol(m.symbol) === baseSymbol(symbol));
      if (!match || !Number.isFinite(match.mark_price) || match.mark_price <= 0) continue;
      result[symbol] = {
        ...FALLBACK_PERP_QUOTES[symbol],
        markPrice: match.mark_price,
        openInterestBase: match.open_interest,
        volume24hUsd: match.day_volume_usd,
        fundingRate8h: match.eight_hour_funding_rate,
        source: 'live',
      };
    }
  } catch {
    // Keep fallback quotes. The UI shows the source badge so testers know the price is static.
  }
  return result;
}

/** Best-effort orderbook mid for one perp. Returns null if the book is unavailable. */
export async function fetchPerpOrderbookMid(symbol: PerpSymbol): Promise<number | null> {
  try {
    const client = new PhoenixHttpClient({ apiUrl: PHOENIX_API });
    const book = await withTimeout(
      client.orderbook().getOrderbook(baseSymbol(symbol)),
      REQUEST_TIMEOUT_MS
    );
    const mid = book.mid;
    return typeof mid === 'number' && Number.isFinite(mid) && mid > 0 ? mid : null;
  } catch {
    return null;
  }
}
