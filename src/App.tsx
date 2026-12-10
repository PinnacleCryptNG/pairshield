import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { AnimatePresence, motion } from 'motion/react';
import { Activity, CircleAlert, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Landing } from './components/Landing';
import { Button, TextLink } from './components/Button';
import { RiskPreviewModal } from './components/RiskPreviewModal';
import { PayoffChart } from './components/PayoffChart';
import { PositionsDrawer } from './components/PositionsDrawer';
import { AnimatedNumber } from './components/AnimatedNumber';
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


const spring = { type: 'spring' as const, stiffness: 480, damping: 38 };
const EASE = [0.22, 1, 0.36, 1] as const;
const usd0 = (n: number) => formatUsd(n, 0);
const usd2 = (n: number) => formatUsd(n);

interface MarketListProps {
  markets: UiMarket[];
  selectedKey: string;
  onSelect: (key: string) => void;
  loading: boolean;
  emptyText: string;
}

/** One scrolling list. The selection slides between rows instead of blinking. */
function MarketList({ markets, selectedKey, onSelect, loading, emptyText }: MarketListProps) {
  return (
    <div className="market-list">
      {markets.map((m, i) => {
        const active = m.key === selectedKey;
        return (
          <motion.button
            key={m.key}
            type="button"
            aria-pressed={active}
            title={m.title}
            onClick={() => onSelect(m.key)}
            className="market-row"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: Math.min(i, 12) * 0.025, ease: EASE }}
          >
            {active && <motion.span layoutId="market-active" className="market-row-bg" transition={spring} />}
            <span className="market-row-title">{m.title}</span>
            <span className="market-quotes num">
              <span className="yes">YES {formatCents(m.impliedYes)}</span>
              <span className="no">NO {formatCents(1 - m.impliedYes)}</span>
            </span>
            <span className="market-row-meta">
              <span className="chip" title={m.onchainMarket?.collateralMint ?? 'Demo market'}>
                {collateralLabel(m)}
              </span>
              <span className="prob" aria-hidden="true">
                <motion.span
                  style={{ width: '100%' }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: m.impliedYes }}
                  transition={{ duration: 0.8, delay: 0.1 + Math.min(i, 12) * 0.025, ease: EASE }}
                />
              </span>
            </span>
          </motion.button>
        );
      })}

      {loading && markets.length <= 2 && [0, 1, 2, 3].map((k) => <div key={k} className="skeleton" aria-hidden="true" />)}
      {loading && (
        <div role="status" aria-live="polite" className="list-note">
          <RefreshCw className="spin" />
          Scanning devnet for more markets…
        </div>
      )}
      {!loading && markets.length === 0 && <p className="list-note">{emptyText}</p>}
    </div>
  );
}

interface SegOption<T extends string> {
  v: T;
  text: string;
  sub?: string;
  title?: string;
}

/** Two-way switch whose fill slides to the chosen side. */
function Seg<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: SegOption<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)} title={o.title}>
          {value === o.v && <motion.span layoutId={id} className="seg-pill" transition={spring} />}
          <span className="t num">
            {o.text}
            {o.sub && <small>{o.sub}</small>}
          </span>
        </button>
      ))}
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
      ? 'Scanning…'
      : `${liveMarkets?.length ?? 0} live`;
  const base = perpSymbol.replace('-PERP', '');
  const signLabel = executable ? 'Inspect risk & sign' : 'Preview risk';
  const signDisabled = !executable && publicKey !== null;
  const openPreview = () => setPreviewOpen(true);

  return (
    <motion.div className="app" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
      <Navbar positionCount={positions.length} onOpenPositions={() => setDrawerOpen(true)} />

      <main className="workspace">
        {/* ---------------- Markets ---------------- */}
        <section className="col-markets panel panel-pad" aria-labelledby="markets-title">
          <div className="section-head">
            <h2 id="markets-title">Event markets</h2>
            <div className="section-actions">
              <span className={`chip ${marketsError ? 'loss' : marketsLoading ? '' : 'live'}`}>
                <Activity />
                <span>{marketStatus}</span>
              </span>
              <Button tone="ghost" className="btn-icon" onClick={loadMarkets} aria-label="Refresh markets">
                <RefreshCw size={16} strokeWidth={1.6} className={marketsLoading ? 'spin' : undefined} />
              </Button>
            </div>
          </div>

          <div className="tabs" role="tablist" aria-label="Market status">
            {(['open', 'closed'] as const).map((pane) => (
              <button
                key={pane}
                type="button"
                role="tab"
                className="tab"
                aria-selected={marketPane === pane}
                onClick={() => setMarketPane(pane)}
              >
                {marketPane === pane && <motion.span layoutId="market-tab" className="tab-pill" transition={spring} />}
                <span className="t">
                  {pane === 'open' ? 'Open' : 'Closed'}
                  <span className="num">{pane === 'open' ? openMarkets.length : closedMarkets.length}</span>
                </span>
              </button>
            ))}
          </div>

          <MarketList
            key={marketPane}
            markets={visibleMarkets}
            selectedKey={selected.key}
            onSelect={setSelectedKey}
            loading={marketsLoading}
            emptyText={marketPane === 'open' ? 'No open markets yet. Create a USDG pool to start one.' : 'No closed markets.'}
          />

          {marketsError && (
            <p className="notice notice-row">
              <CircleAlert />
              <span>Could not read devnet ({marketsError}). Showing demo markets only.</span>
            </p>
          )}

          <Button
            tone="ghost"
            className="btn-block"
            style={{ marginTop: 12 }}
            onClick={handleCreateUsdgMarket}
            disabled={creatingPool || !publicKey}
            title={publicKey ? 'Create a USDG-collateral pm-AMM market on devnet' : 'Connect a wallet to create a pool'}
          >
            {creatingPool ? 'Creating pool…' : '+ New USDG pool'}
          </Button>
        </section>

        {/* ---------------- Ticket ---------------- */}
        <section className="col-ticket panel panel-pad ticket" aria-label="Hedge ticket">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selected.key}
              className="ticket-head"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25, ease: EASE }}
            >
              <div className="ticket-kicker">
                <span className={`chip ${selected.onchain && !selected.resolvedOrExpired ? 'live' : ''}`}>
                  {selected.onchain ? (selected.resolvedOrExpired ? 'Closed market' : 'Live on devnet') : 'Demo market'}
                </span>
                <span className="fine">{selected.category}</span>
              </div>
              <h1 className="market-title" title={selected.title}>
                {selected.title}
              </h1>
              <p className="thesis measure">{selected.thesis}</p>
            </motion.div>
          </AnimatePresence>

          <div className="leg" data-leg="iris">
            <div className="leg-head">
              <span className="leg-name">pm-AMM leg</span>
              <span className="label">Your thesis side</span>
            </div>
            <Seg
              id="seg-stance"
              label="Thesis side"
              value={stance}
              onChange={setStance}
              options={(['YES', 'NO'] as const).map((side) => ({
                v: side,
                text: side,
                sub: formatCents(side === 'YES' ? selected.impliedYes : 1 - selected.impliedYes),
              }))}
            />
          </div>

          <div className="leg" data-leg="ember">
            <div className="leg-head">
              <span className="leg-name">Phoenix perp leg</span>
              <span className={`chip ${quote.source === 'live' ? 'live' : ''}`}>
                {quote.source === 'live' ? 'Live Phoenix' : 'Fallback price'}
              </span>
            </div>
            <div className="perp-grid" role="group" aria-label="Perp market">
              {PERP_SYMBOLS.map((s) => (
                <button key={s} type="button" aria-pressed={perpSymbol === s} onClick={() => setPerpSymbol(s)} className="perp">
                  <span className="perp-sym">{s.replace('-PERP', '')}</span>
                  <span className="perp-px num">{formatUsd(quotes[s].markPrice)}</span>
                </button>
              ))}
            </div>
            <Seg
              id="seg-dir"
              label="Perp direction"
              value={perpDirection}
              onChange={setPerpDirection}
              options={(['LONG', 'SHORT'] as const).map((dir) => ({ v: dir, text: `${dir} ${base}`, title: `${dir} ${perpSymbol}` }))}
            />
            <div className="perp-meta num">
              <span>Max {quote.maxLeverage}x</span>
              <span>Mid {orderbookMid !== null ? formatUsd(orderbookMid) : 'n/a'}</span>
              {quote.volume24hUsd !== undefined && <span>24h vol {formatUsd(quote.volume24hUsd, 0)}</span>}
              {quote.fundingRate8h !== undefined && <span>8h funding {formatPct(quote.fundingRate8h * 100, 4)}</span>}
            </div>
          </div>

          <div className="fields">
            <div className="field">
              <div className="field-head">
                <span className="label">Total capital, USDG</span>
                {publicKey && (
                  <span className="label num">Balance {usdgBalance === null ? '…' : formatUsd(usdgBalance)}</span>
                )}
              </div>
              <AnimatedNumber className="field-value num" value={totalUsdc} format={usd0} duration={0.3} />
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

            <div className="field">
              <div className="field-head">
                <span className="label">Capital split</span>
                <span className="label num">
                  {hedgeRatioPct}% / {100 - hedgeRatioPct}%
                </span>
              </div>
              <div className="split-ends num">
                <span>
                  <span className="iris">pm-AMM </span>
                  <b>
                    <AnimatedNumber value={simulation.pmAllocationUsdc} format={usd2} duration={0.3} />
                  </b>
                </span>
                <span>
                  <b>
                    <AnimatedNumber value={simulation.perpMarginUsdc} format={usd2} duration={0.3} />
                  </b>
                  <span className="ember"> perp margin</span>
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
                className="range range-split"
                style={rangeStyle(hedgeRatioPct, 0, 100)}
              />
            </div>

            <div className="field">
              <div className="field-head">
                <span className="label">Perp leverage</span>
                <span className={`field-inline num ${leverage >= 10 ? 'loss' : ''}`}>{leverage}x</span>
              </div>
              <input
                type="range"
                min={1}
                max={maxLev}
                step={1}
                value={leverage}
                aria-label="Perp leverage"
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="range range-lev"
                style={rangeStyle(leverage, 1, maxLev)}
              />
            </div>
          </div>
        </section>

        {/* ---------------- Analysis ---------------- */}
        <aside className="col-analysis" aria-label="Risk preview">
          <div className="panel panel-pad" style={{ display: 'grid', gap: 14 }}>
            <div className="stat-grid">
              <div className="stat">
                <span className="k">Phoenix liquidation</span>
                <AnimatedNumber className="v num" value={simulation.liquidationPrice} format={usd2} />
                <span className="s num loss">{formatPct(-simulation.distanceToLiqPct)} away</span>
              </div>
              <div className="stat">
                <span className="k">Max pm-AMM payout</span>
                <span className="v num gain">
                  +<AnimatedNumber value={simulation.pmMaxPayout} format={usd2} />
                </span>
                <span className="s num" style={{ color: 'var(--ink-3)' }}>
                  {simulation.pmShares.toFixed(1)} {stance} shares
                </span>
              </div>
              <div className="stat">
                <span className="k">Perp notional</span>
                <AnimatedNumber className="v num" value={simulation.perpNotionalUsdc} format={usd2} />
                <span className="s num" style={{ color: 'var(--ink-3)' }}>
                  {perpDirection.toLowerCase()} {base} at {leverage}x
                </span>
              </div>
              <div className="stat">
                <span className="k">{base} mark</span>
                <AnimatedNumber className="v num" value={quote.markPrice} format={usd2} />
                <span className="s" style={{ color: 'var(--ink-3)' }}>
                  {quote.source === 'live' ? 'Phoenix live' : 'Fallback'}
                </span>
              </div>
            </div>

            <div className="sign-row sign-row-desktop">
              <Button tone="accent" className="btn-block" onClick={openPreview} disabled={signDisabled}>
                <ShieldCheck size={18} strokeWidth={1.8} />
                {signLabel}
              </Button>
              {publicKey && !selected.onchain && <span className="fine">Demo market, preview only.</span>}
              {publicKey && selected.onchain && selected.resolvedOrExpired && <span className="fine">This market is closed.</span>}
            </div>

            <AnimatePresence>
              {status && (
                <motion.div
                  key={status.text}
                  className={`banner ${status.kind === 'ok' ? 'gain' : 'loss'}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  role="status"
                >
                  <p>{status.text}</p>
                  {status.sig && (
                    <TextLink href={explorerTxUrl(status.sig)} target="_blank" rel="noreferrer">
                      View on Solana Explorer <ExternalLink size={14} />
                    </TextLink>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {positions.length > 0 && (
              <Button tone="ghost" className="btn-block" onClick={() => setDrawerOpen(true)}>
                <span className="num gain">{positions.length}</span>
                execution{positions.length === 1 ? '' : 's'} saved in this browser
              </Button>
            )}
          </div>

          <div className="panel panel-pad">
            <div className="chart-head">
              <h3>Net PnL vs. underlying move</h3>
              <span className="chip">Estimate, pre-sign</span>
            </div>
            <PayoffChart curve={simulation.curve} />
            <div className="route-note">
              <span className="label">
                {PHOENIX_ROUTE.venue}, {PHOENIX_ROUTE.router}
              </span>
              <p className="fine">{PHOENIX_ROUTE.note}</p>
            </div>
          </div>
        </aside>
      </main>

      <footer className="app-foot">
        Devnet only. Estimates are not financial advice. The pm-AMM leg executes on-chain; the Phoenix perp leg is
        recorded as a paired intent.
      </footer>

      <div className="dock">
        <div className="dock-stat">
          <span className="k">Liquidation</span>
          <span className="v num">
            <AnimatedNumber value={simulation.liquidationPrice} format={usd2} />
          </span>
        </div>
        <div className="dock-stat">
          <span className="k">Max payout</span>
          <span className="v num gain">
            +<AnimatedNumber value={simulation.pmMaxPayout} format={usd0} />
          </span>
        </div>
        <Button tone="accent" onClick={openPreview} disabled={signDisabled}>
          {executable ? 'Review & sign' : 'Preview risk'}
        </Button>
      </div>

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
    </motion.div>
  );
}
