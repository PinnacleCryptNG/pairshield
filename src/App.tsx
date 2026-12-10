import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { Activity, CircleAlert, ExternalLink, RefreshCw } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Landing } from './components/Landing';
import { Button, TextLink } from './components/Button';
import { RiskPreviewModal } from './components/RiskPreviewModal';
import { PayoffChart } from './components/PayoffChart';
import { PositionsDrawer } from './components/PositionsDrawer';
import { formatCents, formatPct, formatUsd } from './lib/format';
import {
  PERP_SYMBOLS,
  PHOENIX_ROUTE,
  FALLBACK_PERP_QUOTES,
  fetchPerpOrderbookMid,
  fetchPerpQuotes,
} from './lib/phoenix';
import type { PerpQuote, PerpSymbol } from './lib/phoenix';
import { buildCreateUsdgMarketTx, buildMintCompleteSetTx, fetchPmMarkets, getUsdgBalance, USDG_MINT } from './lib/pmAmm';
import type { PmMarket } from './lib/pmAmm';
import { simulateHybridStrategy } from './lib/riskEngine';
import { explorerTxUrl } from './lib/devnet';
import { usePositions } from './lib/positions';
import type { PositionRecord } from './lib/positions';

/** A market as the UI sees it: either a live devnet pm-AMM market or a labeled demo. */
interface UiMarket {
  key: string;
  title: string;
  category: string;
  onchain: boolean;
  onchainMarket?: PmMarket;
  impliedYes: number;
  thesis: string;
  perpHint: PerpSymbol;
  perpDirectionHint: 'LONG' | 'SHORT';
  resolvedOrExpired: boolean;
}

const DEMO_MARKETS: UiMarket[] = [
  {
    key: 'demo-nvda-q4-beat',
    title: 'Will NVIDIA beat Q4 earnings and raise guidance?',
    category: 'Equities · demo',
    onchain: false,
    impliedYes: 0.68,
    thesis: 'Pair YES with a long NVDA-PERP, or hold NO as downside earnings insurance.',
    perpHint: 'NVDA-PERP',
    perpDirectionHint: 'LONG',
    resolvedOrExpired: false,
  },
  {
    key: 'demo-fed-cut-dec',
    title: 'Will the Fed cut rates by 25bps at the next FOMC?',
    category: 'Macro · demo',
    onchain: false,
    impliedYes: 0.62,
    thesis: 'Rate cuts have tended to support gold. Split capital between the binary and GOLD-PERP.',
    perpHint: 'GOLD-PERP',
    perpDirectionHint: 'LONG',
    resolvedOrExpired: false,
  },
];

function toUiMarket(m: PmMarket): UiMarket {
  return {
    key: m.pubkey,
    title: m.title || `pm-AMM market #${m.marketId}`,
    category: `PREDICT pm-AMM · market #${m.marketId}`,
    onchain: true,
    onchainMarket: m,
    impliedYes: m.impliedYes ?? 0.5,
    thesis: 'Live devnet market. Mint a complete YES + NO set on pm-AMM, then pair it with a Phoenix perp leg.',
    perpHint: 'NVDA-PERP',
    perpDirectionHint: 'LONG',
    resolvedOrExpired: m.resolved || m.expired,
  };
}

/** Fills the range track up to the current value. One accent for every slider. */
const rangeStyle = (value: number, min: number, max: number) =>
  ({ '--p': `${((value - min) / (max - min || 1)) * 100}%` }) as CSSProperties;

const icon = { size: 18, strokeWidth: 1.5 } as const;

function friendlyError(err: unknown): string {
  const anyErr = err as { message?: string; error?: { message?: string }; logs?: string[] };
  const msg = anyErr?.error?.message || anyErr?.message || String(err);
  if (/User rejected/i.test(msg)) return 'Transaction cancelled in wallet.';
  if (/Blockhash not found|expired/i.test(msg)) return 'Transaction expired. Try again.';
  return msg.length > 400 ? `${msg.slice(0, 400)}…` : msg;
}

function collateralLabel(m: UiMarket): string {
  if (!m.onchainMarket) return 'Demo';
  if (m.onchainMarket.collateralMint === USDG_MINT.toBase58()) return 'USDG';
  const mint = m.onchainMarket.collateralMint;
  return `${mint.slice(0, 4)}…${mint.slice(-4)}`;
}

interface MarketListProps {
  markets: UiMarket[];
  selectedKey: string;
  onSelect: (key: string) => void;
  loading: boolean;
  emptyText: string;
}

/** One scrolling list. Open and closed are tabs, so a phone never fits two card columns. */
function MarketList({ markets, selectedKey, onSelect, loading, emptyText }: MarketListProps) {
  return (
    <div className="market-list">
      {markets.map((m) => {
        const active = m.key === selectedKey;
        return (
          <button
            key={m.key}
            type="button"
            aria-pressed={active}
            title={m.title}
            onClick={() => onSelect(m.key)}
            className="market-row"
          >
            <span className="chip" title={m.onchainMarket?.collateralMint ?? 'Demo market'}>
              <span>{collateralLabel(m)}</span>
            </span>
            <span className="market-row-copy">
              <span className="market-row-title">{m.title}</span>
              <span className="prob" aria-hidden="true">
                <span style={{ width: `${m.impliedYes * 100}%` }} />
              </span>
            </span>
            <span className="market-quotes num">
              <span>YES {formatCents(m.impliedYes)}</span>
              <span>NO {formatCents(1 - m.impliedYes)}</span>
            </span>
          </button>
        );
      })}

      {loading && (
        <div role="status" aria-live="polite" className="list-note">
          <RefreshCw {...icon} className="spin" />
          Loading more markets…
        </div>
      )}
      {!loading && markets.length === 0 && <p className="list-note">{emptyText}</p>}
    </div>
  );
}

export default function App() {
  const [entered, setEntered] = useState(false);
  const [marketPane, setMarketPane] = useState<'open' | 'closed'>('open');
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const { positions, add, clear } = usePositions();

  const [liveMarkets, setLiveMarkets] = useState<PmMarket[] | null>(null);
  const [marketsLoading, setMarketsLoading] = useState(true);
  const [marketsError, setMarketsError] = useState<string | null>(null);

  const [quotes, setQuotes] = useState<Record<PerpSymbol, PerpQuote>>(FALLBACK_PERP_QUOTES);
  const [orderbookMid, setOrderbookMid] = useState<number | null>(null);

  const [selectedKey, setSelectedKey] = useState<string>(DEMO_MARKETS[0].key);
  const [perpSymbol, setPerpSymbol] = useState<PerpSymbol>('NVDA-PERP');
  const [perpDirection, setPerpDirection] = useState<'LONG' | 'SHORT'>('LONG');
  const [stance, setStance] = useState<'YES' | 'NO'>('YES');
  const [totalUsdc, setTotalUsdc] = useState<number>(250);
  const [hedgeRatioPct, setHedgeRatioPct] = useState<number>(40);
  const [leverage, setLeverage] = useState<number>(5);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string; sig?: string } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closePreview = useCallback(() => setPreviewOpen(false), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const [usdgBalance, setUsdgBalance] = useState<number | null>(null);

  const uiMarkets: UiMarket[] = useMemo(() => {
    const live = (liveMarkets ?? []).map(toUiMarket);
    return [...live, ...DEMO_MARKETS];
  }, [liveMarkets]);

  const selected = uiMarkets.find((m) => m.key === selectedKey) ?? uiMarkets[0];

  const openMarkets = useMemo(() => uiMarkets.filter((m) => !m.resolvedOrExpired), [uiMarkets]);
  const closedMarkets = useMemo(() => uiMarkets.filter((m) => m.resolvedOrExpired), [uiMarkets]);

  
  const [creatingPool, setCreatingPool] = useState(false);
  const handleCreateUsdgMarket = async () => {
    if (!publicKey || !sendTransaction || creatingPool) return;
    setCreatingPool(true);
    try {
      const { tx, signers } = await buildCreateUsdgMarketTx(connection, publicKey, 'SOL > $62.00 (+3.8% Hedge Window)', 25);
      const sim = await connection.simulateTransaction(tx);
      if (sim.value.err) {
        const lastLog = (sim.value.logs || []).slice(-3).join(' | ');
        throw new Error(`Simulation failed (${JSON.stringify(sim.value.err)}): ${lastLog}`);
      }
      const sig = await sendTransaction(tx, connection, { signers });
      await connection.confirmTransaction(sig, 'confirmed');
      await loadMarkets();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create USDG pool');
    } finally {
      setCreatingPool(false);
    }
  };

  const loadMarkets = useCallback(async () => {
    setMarketsLoading(true);
    setMarketsError(null);
    try {
      const pickDefault = (markets: PmMarket[]) => {
        const open = markets.filter((m) => !m.resolved && !m.expired);
        const preferred = open.find((m) => m.collateralMint === USDG_MINT.toBase58()) ?? open[0];
        if (!preferred) return;
        setSelectedKey((prev) => {
          // Keep the user's own choice once they've made one; only replace demo or unknown selections.
          const isLive = markets.some((m) => m.pubkey === prev);
          return prev.startsWith('demo-') || !isLive ? preferred.pubkey : prev;
        });
      };
      // Markets arrive in batches (open first). Each batch updates the lists right away.
      const list = await fetchPmMarkets(connection, 24, (partial) => {
        setLiveMarkets(partial);
        pickDefault(partial);
      });
      setLiveMarkets(list);
      pickDefault(list);
    } catch (err) {
      setMarketsError(err instanceof Error ? err.message : 'Could not read devnet');
      setLiveMarkets([]);
    } finally {
      setMarketsLoading(false);
    }
  }, [connection]);

  useEffect(() => {
    loadMarkets();
  }, [loadMarkets]);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const next = await fetchPerpQuotes();
      if (!cancelled) setQuotes(next);
    };
    refresh();
    const id = window.setInterval(refresh, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchPerpOrderbookMid(perpSymbol).then((mid) => {
      if (!cancelled) setOrderbookMid(mid);
    });
    return () => {
      cancelled = true;
    };
  }, [perpSymbol]);

  useEffect(() => {
    if (!publicKey) {
      // Drop the previous wallet's balance immediately. The read itself stays in the promise below.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUsdgBalance(null);
      return;
    }
    let cancelled = false;
    getUsdgBalance(connection, publicKey).then((b) => {
      if (!cancelled) setUsdgBalance(b);
    });
    return () => {
      cancelled = true;
    };
  }, [connection, publicKey, status]);

  useEffect(() => {
    // Re-apply a market's perp hint only when the user switches market, not on every refresh.
    /* eslint-disable react-hooks/set-state-in-effect */
    setPerpSymbol(selected.perpHint);
    setPerpDirection(selected.perpDirectionHint);
    setStatus(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.key]);

  const quote = quotes[perpSymbol];
  const maxLev = quote.maxLeverage;
  useEffect(() => {
    // A newly selected perp can have a lower max than the leverage already chosen.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (leverage > maxLev) setLeverage(maxLev);
  }, [maxLev, leverage]);

  const simulation = useMemo(
    () =>
      simulateHybridStrategy({
        totalUsdc,
        hedgeRatioPct,
        eventProbYes: selected.impliedYes,
        userStance: stance,
        perpDirection,
        entryPrice: quote.markPrice,
        leverage,
      }),
    [totalUsdc, hedgeRatioPct, selected.impliedYes, stance, perpDirection, quote.markPrice, leverage]
  );

  const executable = selected.onchain && !selected.resolvedOrExpired && !!selected.onchainMarket;

  /** Polls the signature for up to 2 minutes. Devnet can be slower than the old 30s timeout. */
  const waitForSignature = async (sig: string): Promise<'confirmed' | 'failed' | 'pending'> => {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      const { value } = await connection.getSignatureStatus(sig, { searchTransactionHistory: true });
      if (value?.err) return 'failed';
      if (value && (value.confirmationStatus === 'confirmed' || value.confirmationStatus === 'finalized')) {
        return 'confirmed';
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    return 'pending';
  };

  const handleExecute = async () => {
    if (!publicKey) {
      setStatus({ kind: 'err', text: 'Connect Solflare or Phantom on Solana devnet first.' });
      return;
    }
    if (!executable || !selected.onchainMarket) return;

    const pmUsdc = simulation.pmAllocationUsdc;
    if (pmUsdc <= 0) {
      setStatus({ kind: 'err', text: 'Allocate some capital to the pm-AMM leg.' });
      return;
    }

    setSubmitting(true);
    setStatus(null);
    let sig: string;
    try {
      const balance = await getUsdgBalance(connection, publicKey);
      const solLamports = await connection.getBalance(publicKey);
      if (solLamports < 5_000_000) {
        throw new Error('Not enough devnet SOL for transaction fees. Click "Get Devnet SOL" in the top bar first.');
      }
      void balance;

      const tx = await buildMintCompleteSetTx(connection, publicKey, selected.onchainMarket, pmUsdc, {
        app: 'PairShield',
        venue: 'pm-AMM',
        market: selected.onchainMarket.pubkey,
        stance,
        usdc: pmUsdc,
        perp: perpSymbol,
        perpDir: perpDirection,
        leverage,
        perpMarginUsdc: simulation.perpMarginUsdc,
      });

      // Simulate before the wallet opens, so the real reason shows here instead of a vague wallet warning.
      // If the pre-check itself can't run, skip it and let the wallet decide.
      let preflightErr: unknown = null;
      let preflightLogs: string[] = [];
      try {
        const pre = await connection.simulateTransaction(tx, undefined, false);
        preflightErr = pre.value.err;
        preflightLogs = pre.value.logs ?? [];
      } catch {
        preflightErr = null;
      }
      // Signature-only errors come from the unsigned pre-check, not from the program, so ignore them.
      if (preflightErr && !JSON.stringify(preflightErr).includes('Signature')) {
        const logs = preflightLogs.slice(-4).join(' | ');
        throw new Error(
          `Simulation failed: ${JSON.stringify(preflightErr)}${logs ? `. Program logs: ${logs}` : ''}`
        );
      }

      sig = await sendTransaction(tx, connection, { skipPreflight: true, maxRetries: 3 });

      // Save right away, so a slow confirmation can't lose the record.
      const record: PositionRecord = {
        id: sig,
        createdAt: Date.now(),
        signature: sig,
        cluster: 'devnet',
        marketPubkey: selected.onchainMarket.pubkey,
        marketTitle: selected.title,
        stance,
        pmUsdc,
        perpSymbol,
        perpDirection,
        leverage,
        perpMarginUsdc: simulation.perpMarginUsdc,
      };
      add(record);
    } catch (err) {
      setStatus({ kind: 'err', text: friendlyError(err) });
      setSubmitting(false);
      return;
    }

    setSubmitting(false);
    setPreviewOpen(false);
    const sentSig = sig;
    setStatus({ kind: 'ok', text: 'Sent to devnet. Waiting for confirmation…', sig: sentSig });

    const result = await waitForSignature(sentSig);
    if (result === 'confirmed') {
      setStatus({
        kind: 'ok',
        text: `Confirmed. Minted ${pmUsdc.toFixed(2)} YES + NO on pm-AMM and recorded the perp pairing.`,
        sig: sentSig,
      });
    } else if (result === 'failed') {
      setStatus({
        kind: 'err',
        text: 'The transaction reached devnet but failed. Open the explorer link to see why.',
        sig: sentSig,
      });
    } else {
      setStatus({
        kind: 'ok',
        text: 'Not confirmed after 2 minutes. It may still confirm. Check the explorer link before trying again.',
        sig: sentSig,
      });
    }
  };

  if (!entered) {
    return <Landing onEnter={() => setEntered(true)} />;
  }

  const visibleMarkets = marketPane === 'open' ? openMarkets : closedMarkets;
  const marketStatus = marketsError
    ? 'Devnet unreachable'
    : marketsLoading
      ? 'Scanning devnet…'
      : `${liveMarkets?.length ?? 0} live pm-AMM`;

  return (
    <div className="min-h-screen">
      <Navbar positionCount={positions.length} onOpenPositions={() => setDrawerOpen(true)} />

      <main className="workspace">
        <section className="col-side">
          <div className="section-head">
            <h2>Event markets</h2>
            <div className="section-actions">
              <Button
                tone="ghost"
                onClick={handleCreateUsdgMarket}
                disabled={creatingPool || !publicKey}
              >
                {creatingPool ? 'Creating…' : '+ USDG Pool'}
              </Button>
              <span className={`chip ${marketsError ? 'loss' : ''}`}>
                <Activity {...icon} />
                <span>{marketStatus}</span>
              </span>
              <Button tone="ghost" className="btn-icon" onClick={loadMarkets} aria-label="Refresh markets">
                <RefreshCw {...icon} className={marketsLoading ? 'spin' : undefined} />
              </Button>
            </div>
          </div>

          <div className="tabs" role="tablist" aria-label="Market status">
            <button
              type="button"
              role="tab"
              className="tab"
              aria-selected={marketPane === 'open'}
              onClick={() => setMarketPane('open')}
            >
              Open <span className="num">{openMarkets.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              className="tab"
              aria-selected={marketPane === 'closed'}
              onClick={() => setMarketPane('closed')}
            >
              Closed <span className="num">{closedMarkets.length}</span>
            </button>
          </div>

          <MarketList
            markets={visibleMarkets}
            selectedKey={selected.key}
            onSelect={setSelectedKey}
            loading={marketsLoading}
            emptyText={marketPane === 'open' ? 'No open markets yet.' : 'No closed markets.'}
          />

          {marketsError && (
            <p className="notice notice-row">
              <CircleAlert {...icon} className="shrink-0" />
              <span>Could not read devnet ({marketsError}). Showing demo markets only.</span>
            </p>
          )}

          <div className="perp-block">
            <div className="section-head">
              <h2>Phoenix perp</h2>
              <span className="chip">{quote.source === 'live' ? 'Live Phoenix' : 'Fallback price'}</span>
            </div>

            <div className="perp-grid">
              {PERP_SYMBOLS.map((s) => {
                const active = perpSymbol === s;
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPerpSymbol(s)}
                    className="perp"
                  >
                    <span className="perp-sym">{s}</span>
                    <span className="perp-px num">{formatUsd(quotes[s].markPrice)}</span>
                  </button>
                );
              })}
            </div>

            <div className="meta-row num">
              <span>Max leverage {quote.maxLeverage}x</span>
              <span>Mid {orderbookMid !== null ? formatUsd(orderbookMid) : 'n/a'}</span>
              {quote.volume24hUsd !== undefined && <span>24h vol {formatUsd(quote.volume24hUsd)}</span>}
              {quote.fundingRate8h !== undefined && (
                <span>8h funding {formatPct(quote.fundingRate8h * 100, 4)}</span>
              )}
            </div>

            <div className="route-note">
              <div className="label">
                {PHOENIX_ROUTE.venue} · {PHOENIX_ROUTE.router}
              </div>
              <p className="fine">{PHOENIX_ROUTE.note}</p>
            </div>
          </div>
        </section>

        <section className="col-main">
          <div className="ticket-head">
            <div className="min-w-0">
              <h1 className="market-title line-clamp-3" title={selected.title}>
                {selected.title}
              </h1>
              <p className="lead-in measure">One view. Two instruments. Zero blind signing.</p>
            </div>
            <div className="mark-readout">
              <div className="label">{perpSymbol} mark</div>
              <div className="mark-px num">{formatUsd(quote.markPrice)}</div>
            </div>
          </div>
          <p className="thesis measure">{selected.thesis}</p>

          <div className="choice-grid">
            <div>
              <div className="choice-label">
                <span className="label">pm-AMM leg · thesis side</span>
              </div>
              <div className="seg">
                {(['YES', 'NO'] as const).map((side) => {
                  const cents = formatCents(side === 'YES' ? selected.impliedYes : 1 - selected.impliedYes);
                  return (
                    <button
                      key={side}
                      type="button"
                      aria-pressed={stance === side}
                      onClick={() => setStance(side)}
                    >
                      {side} {cents}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="choice-label">
                <span className="label">Phoenix perp leg · {leverage}x</span>
              </div>
              <div className="seg">
                {(['LONG', 'SHORT'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    aria-pressed={perpDirection === dir}
                    onClick={() => setPerpDirection(dir)}
                    title={`${dir} ${perpSymbol.replace('-PERP', '')}`}
                  >
                    {dir} {perpSymbol.replace('-PERP', '')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="fields">
            <div>
              <div className="field-head">
                <span className="label">Total capital (USDG)</span>
              </div>
              <div className="field-value num">{formatUsd(totalUsdc)}</div>
              <input
                type="range"
                min={50}
                max={2000}
                step={50}
                value={totalUsdc}
                aria-label="Total capital in USDG"
                onChange={(e) => setTotalUsdc(Number(e.target.value))}
                className="range"
                style={rangeStyle(totalUsdc, 50, 2000)}
              />
            </div>

            <div>
              <div className="field-head">
                <span className="label">
                  Split: {hedgeRatioPct}% pm-AMM / {100 - hedgeRatioPct}% perp margin
                </span>
                <span className="field-inline num">
                  {formatUsd(simulation.pmAllocationUsdc)} / {formatUsd(simulation.perpMarginUsdc)}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={90}
                step={5}
                value={hedgeRatioPct}
                aria-label="Capital split between pm-AMM and perp margin"
                onChange={(e) => setHedgeRatioPct(Number(e.target.value))}
                className="range"
                style={rangeStyle(hedgeRatioPct, 10, 90)}
              />
            </div>

            <div>
              <div className="field-head">
                <span className="label">Perp leverage</span>
                <span className="field-inline num">{leverage}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={maxLev}
                step={1}
                value={leverage}
                aria-label="Perp leverage"
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="range"
                style={rangeStyle(leverage, 1, maxLev)}
              />
            </div>
          </div>

          <div className="action-row">
            <div className="action-stat">
              <div className="label">Phoenix liquidation price</div>
              <strong className="num">
                {formatUsd(simulation.liquidationPrice)}{' '}
                <span className="loss">({formatPct(-simulation.distanceToLiqPct)})</span>
              </strong>
            </div>
            <div className="action-stat">
              <div className="label">Max pm-AMM payout</div>
              <strong className="num gain">+{formatUsd(simulation.pmMaxPayout)}</strong>
            </div>
            <Button tone="accent" onClick={() => setPreviewOpen(true)} disabled={!executable && publicKey !== null}>
              {executable ? 'Inspect risk & sign' : 'Preview risk'}
            </Button>
          </div>

          {publicKey && (
            <div className="balance-row num">
              <span className="label">USDG balance {usdgBalance === null ? '…' : formatUsd(usdgBalance)}</span>
              {!selected.onchain && <span className="chip">Demo market · preview only</span>}
              {selected.onchain && selected.resolvedOrExpired && <span className="chip">This market is closed</span>}
            </div>
          )}

          {status && (
            <div className={`banner ${status.kind === 'ok' ? 'gain' : 'loss'}`}>
              <p>{status.text}</p>
              {status.sig && (
                <TextLink href={explorerTxUrl(status.sig)} target="_blank" rel="noreferrer">
                  View on Solana Explorer <ExternalLink {...icon} />
                </TextLink>
              )}
            </div>
          )}

          {positions.length > 0 && (
            <Button tone="ghost" className="btn-block stack-top" onClick={() => setDrawerOpen(true)}>
              <span className="num gain">{positions.length}</span>
              execution{positions.length === 1 ? '' : 's'} saved in this browser. Open My positions
            </Button>
          )}

          <div className="chart-block">
            <div className="chart-head">
              <h3>Net PnL vs. underlying move</h3>
              <span className="chip">Estimate · pre-sign</span>
            </div>
            <PayoffChart curve={simulation.curve} />
          </div>
        </section>
      </main>

      <footer className="app-foot">
        Devnet only. Estimates are not financial advice. pm-AMM leg executes on-chain; the Phoenix perp leg is recorded as a paired intent.
      </footer>

      <RiskPreviewModal
        open={previewOpen}
        onClose={closePreview}
        onConfirm={handleExecute}
        submitting={submitting}
        executable={executable}
        eventTitle={selected.title}
        perpSymbol={perpSymbol}
        perpDirection={perpDirection}
        userStance={stance}
        leverage={leverage}
        sim={simulation}
        error={status?.kind === 'err' ? status.text : null}
      />

      <PositionsDrawer open={drawerOpen} onClose={closeDrawer} positions={positions} onClear={clear} />
    </div>
  );
}

