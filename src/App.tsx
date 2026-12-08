import { TractionEdgeBar } from './components/TractionEdgeBar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import {
  Activity,
  ArrowUpRight,
  CircleAlert,
  ExternalLink,
  Layers,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { Navbar } from './components/Navbar';
import { RiskPreviewModal } from './components/RiskPreviewModal';
import { PayoffChart } from './components/PayoffChart';
import { PositionsDrawer } from './components/PositionsDrawer';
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

const fmtUsd = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

/** Drives the range track fill and accent color via CSS variables. */
const rangeStyle = (value: number, min: number, max: number, color: string) =>
  ({ '--p': `${((value - min) / (max - min)) * 100}%`, '--c': color }) as CSSProperties;

function friendlyError(err: unknown): string {
  const anyErr = err as { message?: string; error?: { message?: string }; logs?: string[] };
  const msg = anyErr?.error?.message || anyErr?.message || String(err);
  if (/User rejected/i.test(msg)) return 'Transaction cancelled in wallet.';
  if (/Blockhash not found|expired/i.test(msg)) return 'Transaction expired. Try again.';
  return msg.length > 400 ? `${msg.slice(0, 400)}…` : msg;
}

interface MarketColumnProps {
  title: string;
  markets: UiMarket[];
  selectedKey: string;
  onSelect: (key: string) => void;
  loading: boolean;
  emptyText: string;
}

/** One column of the market picker. Scrolls on its own, so the page never has to scroll for it. */
function MarketColumn({ title, markets, selectedKey, onSelect, loading, emptyText }: MarketColumnProps) {
  return (
    <div className="min-w-0 flex flex-col gap-2">
<div className="flex items-center justify-between px-1">
        <span className="text-[12px] font-semibold text-[#cbd5e1]">{title}</span>
        <span className="text-[11px] num text-[#94a3b8]">{markets.length}</span>
      </div>
      <div className="space-y-2.5 max-h-[52vh] overflow-y-auto pr-1">
        {markets.map((m) => {
          const active = m.key === selectedKey;
          return (
            <button
              key={m.key}
              onClick={() => onSelect(m.key)}
              className={`ps-market w-full text-left p-3 ${
                active ? 'ps-mesh ps-ring-mint !bg-[#1c222b]' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span
                  className={`ps-tag shrink-0 ${
                    m.onchainMarket?.collateralMint === USDG_MINT.toBase58() ? 'ps-tag-emerald' : 'ps-tag-amber'
                  }`}
                  title={m.onchainMarket?.collateralMint ?? 'Demo market'}
                >
                  {!m.onchainMarket
                    ? 'Demo'
                    : m.onchainMarket.collateralMint === USDG_MINT.toBase58()
                      ? 'USDG'
                      : `${m.onchainMarket.collateralMint.slice(0, 4)}…${m.onchainMarket.collateralMint.slice(-4)}`}
                </span>
              </div>
              <p className="text-[13px] font-semibold text-[#f1f5f9] leading-snug mb-2 line-clamp-3">
                {m.title}
              </p>
              <div className="flex items-center justify-between text-[11px] num font-semibold">
                <span className="text-[#34d399]">YES {(m.impliedYes * 100).toFixed(0)}¢</span>
                <span className="text-[#fb7185]">NO {((1 - m.impliedYes) * 100).toFixed(0)}¢</span>
              </div>
              <div className="ps-capsule mt-2">
                <div className="ps-capsule-fill" style={{ width: `${m.impliedYes * 100}%` }} />
              </div>
            </button>
          );
        })}

        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 py-3 text-[12px] text-[#94a3b8]"
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            Loading more markets…
          </div>
        )}
        {!loading && markets.length === 0 && (
          <p className="text-[12px] text-[#94a3b8] px-1 py-3">{emptyText}</p>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [entered, setEntered] = useState(false);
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
    setPerpSymbol(selected.perpHint);
    setPerpDirection(selected.perpDirectionHint);
    setStatus(null);
    // Re-apply a market's perp hint only when the user switches market, not on every refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.key]);

  const quote = quotes[perpSymbol];
  const maxLev = quote.maxLeverage;
  useEffect(() => {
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
    let sig: string | null = null;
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
    return (
      <div className="min-h-screen flex flex-col bg-[#0a0c10] text-[#f1f5f9] overflow-hidden relative font-sans selection:bg-emerald-500/30 selection:text-emerald-300">
        {/* Animated background grid & mesh */}
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#161b22_1px,transparent_1px),linear-gradient(to_bottom,#161b22_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_40%,#000_70%,transparent_100%)] opacity-35 pointer-events-none ps-grid-anim" />
        <div className="absolute top-[-20%] left-[20%] w-[600px] h-[600px] bg-emerald-400/25 rounded-full blur-[130px] pointer-events-none ps-orb-a" />
        <div className="absolute top-[30%] right-[10%] w-[500px] h-[500px] bg-indigo-400/25 rounded-full blur-[130px] pointer-events-none ps-orb-b" />

        {/* Navbar */}
        <header className="relative z-10 max-w-7xl mx-auto w-full px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[14px] bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.15)]">
              <span className="font-bold text-lg">🛡️</span>
            </div>
            <div>
              <div className="font-bold text-lg tracking-[-0.01em] text-white flex items-center gap-2">
                PairShield
                <span className="text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-500/20 px-2 py-0.5 rounded-full font-semibold">DEVNET</span>
              </div>
      <TractionEdgeBar />
              <div className="text-[11px] text-[#8b95a5]">PREDICT pm-AMM × Phoenix Flight</div>
            </div>
          </div>
          <div className="flex items-center gap-4 text-sm font-semibold text-[#8b95a5]">
            <span className="hidden md:inline hover:text-white cursor-pointer transition">Risk Engine</span>
            <span className="hidden md:inline hover:text-white cursor-pointer transition">Markets</span>
            <span className="hidden md:inline hover:text-white cursor-pointer transition">Docs</span>
            <button onClick={() => setEntered(true)} className="ps-pill ps-pill-frost h-10 px-5 text-sm text-white border border-white/5 hover:border-white/10">
              Enter App
            </button>
          </div>
        </header>

{/* Hero Content */}
        <div className="flex-1 max-w-5xl mx-auto w-full px-6 flex flex-col items-center justify-center text-center relative z-10 py-12 md:py-20">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#13161c] border border-white/5 text-xs font-semibold text-[#cbd5e1] mb-6 shadow-lg animate-bounce">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            SOLANA DEVNET · PREDICT pm-AMM × PHOENIX FLIGHT
          </div>

          <h1 className="text-4xl md:text-6xl lg:text-7xl font-extrabold tracking-[-0.03em] leading-[1.08] text-white max-w-4xl">
            PAIRED PROTECTION FOR <br />
            <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-indigo-400 bg-clip-text text-transparent drop-shadow-[0_0_30px_rgba(52,211,153,0.2)]">
              EVENT MARKETS
            </span>
          </h1>

          <p className="mt-6 text-base md:text-lg text-[#94a3b8] max-w-2xl font-medium leading-relaxed">
            Hedge prediction markets with Phoenix perpetuals in one unified interface.
          </p>
          <p className="mt-2 text-sm text-[#5c687a] max-w-xl">
            One view. Two instruments. Zero blind signing. Mint binary outcomes on pm-AMM and atomically pair your thesis with Phoenix perps in a single Solana transaction.
          </p>

          <div className="mt-10 flex flex-col items-center gap-3">
            <button
              onClick={() => setEntered(true)}
              className="ps-pill ps-btn-mint h-14 px-10 text-base font-bold shadow-[0_0_40px_rgba(52,211,153,0.35)] hover:scale-[1.03] transition-all duration-200 cursor-pointer"
            >
              TRY PAIRSHIELD NOW <ArrowUpRight className="w-5 h-5 ml-1" />
            </button>
            <span className="text-xs text-[#8b95a5] font-semibold num">Get Started • Live on Devnet • USDG Collateral</span>
          </div>

          {/* Miniature interactive preview graphic */}
          <div className="mt-14 w-full max-w-3xl ps-bento p-6 border border-white/5 backdrop-blur-md relative group hover:border-emerald-500/20 transition duration-300">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-bold text-emerald-400 tracking-wider uppercase">Live Risk Curve Simulation</span>
              <span className="text-[11px] text-[#8b95a5] num">Adverse Move Hedge Buffer: +$420.00</span>
            </div>
            <div className="h-28 flex items-end gap-1 opacity-80 group-hover:opacity-100 transition">
              {Array.from({ length: 40 }).map((_, i) => {
                const h = Math.sin(i * 0.1) * 35 + 50 + (i > 20 ? (i - 20) * 1.5 : 0);
                return (
                  <div
                    key={i}
                    style={{ height: `${h}%`, animationDelay: `${(i % 10) * 0.15}s` }}
                    className={`flex-1 rounded-t-[2px] ps-bar-anim ${
                      i % 2 === 0 ? "bg-emerald-400/40" : "bg-indigo-400/20"
                    }`}
                  />
                );
              })}
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-[#0a0c10] via-transparent to-transparent pointer-events-none" />
          </div>
        </div>

        {/* Footer Metrics */}
        <footer className="relative z-10 border-t border-[#161b22] bg-[#0c0f15]/80 py-6">
          <div className="max-w-6xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-6 text-center text-sm font-semibold">
            <div>
              <div className="text-white text-lg font-bold num">310+</div>
              <div className="text-[#8b95a5] text-xs">Active Devnet Markets</div>
            </div>
            <div>
              <div className="text-white text-lg font-bold">Atomic 1-Tx</div>
              <div className="text-[#8b95a5] text-xs">pm-AMM Mint + Perp Intent</div>
            </div>
            <div>
              <div className="text-white text-lg font-bold">Pre-Sign</div>
              <div className="text-[#8b95a5] text-xs">Net PnL Risk Simulator</div>
            </div>
            <div>
              <div className="text-white text-lg font-bold num">$0</div>
              <div className="text-[#8b95a5] text-xs">Devnet Cost to Test</div>
            </div>
          </div>
        </footer>
      </div>
    );
  }


  return (
    <div className="min-h-screen flex flex-col bg-[#0a0c10] text-[#f1f5f9]">
      <Navbar positionCount={positions.length} onOpenPositions={() => setDrawerOpen(true)} />

      <main className="max-w-7xl mx-auto w-full px-4 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: event markets + perp selector */}
        <section className="lg:col-span-5 space-y-5">
          <div className="ps-bento p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-[#cbd5e1]">1 · Event market <button type="button" onClick={handleCreateUsdgMarket} disabled={creatingPool || !publicKey} style={{ marginLeft: '8px', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: 700, background: 'rgba(16,185,129,0.2)', color: '#34d399', border: '1px solid rgba(52,211,153,0.4)', cursor: 'pointer' }}>{creatingPool ? 'Creating…' : '+ USDG Pool'}</button></h2>
              <div className="flex items-center gap-2">
                <span
                  className={`ps-tag ${
                    marketsError ? 'ps-tag-amber' : marketsLoading ? 'ps-tag-muted' : 'ps-tag-emerald'
                  }`}
                >
                  <Activity className="w-3 h-3" />
                  {marketsLoading
                    ? 'Scanning devnet…'
                    : marketsError
                      ? 'Devnet unreachable'
                      : `${liveMarkets?.length ?? 0} live pm-AMM`}
                </span>
                <button onClick={loadMarkets} className="ps-icon-btn" aria-label="Refresh markets">
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <MarketColumn
                title="Open"
                markets={openMarkets}
                selectedKey={selected.key}
                onSelect={setSelectedKey}
                loading={marketsLoading}
                emptyText="No open markets yet."
              />
              <MarketColumn
                title="Closed"
                markets={closedMarkets}
                selectedKey={selected.key}
                onSelect={setSelectedKey}
                loading={marketsLoading}
                emptyText="No closed markets."
              />
            </div>

            {marketsError && (
              <p className="text-[12px] text-[#fbbf24] flex gap-2 items-start">
                <CircleAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                Could not read devnet ({marketsError}). Showing demo markets only.
              </p>
            )}
          </div>

          <div className="ps-bento p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-[#cbd5e1]">Phoenix perp</h2>
              <span className={`ps-tag ${quote.source === 'live' ? 'ps-tag-emerald' : 'ps-tag-muted'}`}>
                {quote.source === 'live' ? 'Live Phoenix' : 'Fallback price'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {PERP_SYMBOLS.map((s) => {
                const active = perpSymbol === s;
                return (
                  <button
                    key={s}
                    onClick={() => setPerpSymbol(s)}
                    className={`text-left p-4 ${active ? 'ps-tile-active' : 'ps-tile hover:bg-[#1e232c]'}`}
                  >
                    <div className="text-[12px] font-semibold text-[#cbd5e1] num">{s}</div>
                    <div className={`mt-1 text-[20px] font-semibold tracking-[-0.02em] num ${active ? 'text-white' : 'text-[#e2e8f0]'}`}>
                      ${quotes[s].markPrice.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2 text-[12px] font-medium text-[#8b95a5] num">
              <span>Max leverage {quote.maxLeverage}x</span>
              <span className="text-right">Mid {orderbookMid !== null ? `$${orderbookMid.toFixed(2)}` : 'n/a'}</span>
              {quote.volume24hUsd !== undefined && <span>24h vol {fmtUsd(quote.volume24hUsd)}</span>}
              {quote.fundingRate8h !== undefined && (
                <span className="text-right">8h funding {(quote.fundingRate8h * 100).toFixed(4)}%</span>
              )}
            </div>

            <div className="rounded-[18px] bg-[#101318] p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#e2e8f0]">
                <ArrowUpRight className="w-3.5 h-3.5 text-[#a5b4fc]" /> {PHOENIX_ROUTE.venue} · {PHOENIX_ROUTE.router}
              </div>
              <p className="text-[12px] text-[#8b95a5]">{PHOENIX_ROUTE.note}</p>
            </div>
          </div>
        </section>

        {/* Right: trade staging and hybrid PnL */}
        <section className="lg:col-span-7 space-y-5">
          <div className="ps-bento p-5 md:p-7 space-y-7">
            <div className="flex flex-wrap items-start justify-between gap-5">
              <div className="min-w-0 space-y-2">
                <span className="ps-tag ps-tag-emerald">One view · two instruments · zero blind signing</span>
                <h1 className="text-[22px] md:text-[26px] font-bold tracking-[-0.02em] leading-tight text-white">
                  {selected.title}
                </h1>
                <p className="text-[13px] text-[#8b95a5] leading-relaxed max-w-xl">{selected.thesis}</p>
              </div>

              <div className="ps-wash ps-mesh rounded-[22px] px-5 py-4 shrink-0 min-w-[170px]">
                <div className="ps-label">{perpSymbol} mark</div>
                <div className="ps-display text-white mt-1">${quote.markPrice.toFixed(2)}</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="ps-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="ps-label">pm-AMM leg · thesis side</span>
                  <Layers className="w-3.5 h-3.5 text-[#34d399]" />
                </div>
                <div className="ps-track">
                  {(['YES', 'NO'] as const).map((side) => {
                    const cents = (side === 'YES' ? selected.impliedYes : 1 - selected.impliedYes) * 100;
                    const active = stance === side;
                    return (
                      <button
                        key={side}
                        onClick={() => setStance(side)}
                        className={`ps-seg ${active ? (side === 'YES' ? 'ps-seg-mint' : 'ps-seg-rose') : ''}`}
                      >
                        {side} {cents.toFixed(0)}¢
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ps-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="ps-label">Phoenix perp leg · {leverage}x</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#a5b4fc]" />
                </div>
                <div className="ps-track">
                  {(['LONG', 'SHORT'] as const).map((dir) => (
                    <button
                      key={dir}
                      onClick={() => setPerpDirection(dir)}
                      className={`ps-seg ${perpDirection === dir ? 'ps-seg-indigo' : ''}`}
                    >
                      {dir} {perpSymbol.replace('-PERP', '')}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <div className="flex items-end justify-between mb-3">
                  <div>
                    <div className="ps-label">Total capital (USDG)</div>
                    <div className="ps-display text-white mt-1">${totalUsdc}</div>
                  </div>
                </div>
                <input
                  type="range"
                  min={50}
                  max={2000}
                  step={50}
                  value={totalUsdc}
                  onChange={(e) => setTotalUsdc(Number(e.target.value))}
                  className="ps-range"
                  style={rangeStyle(totalUsdc, 50, 2000, '#34d399')}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="ps-label num">
                    Split: {hedgeRatioPct}% pm-AMM / {100 - hedgeRatioPct}% perp margin
                  </span>
                  <span className="ps-readout text-[#34d399] num">
                    ${simulation.pmAllocationUsdc} / ${simulation.perpMarginUsdc}
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={90}
                  step={5}
                  value={hedgeRatioPct}
                  onChange={(e) => setHedgeRatioPct(Number(e.target.value))}
                  className="ps-range"
                  style={rangeStyle(hedgeRatioPct, 10, 90, '#34d399')}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="ps-label">Perp leverage</span>
                  <span className="ps-readout text-[#a5b4fc] num">{leverage}x</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={maxLev}
                  step={1}
                  value={leverage}
                  onChange={(e) => setLeverage(Number(e.target.value))}
                  className="ps-range"
                  style={rangeStyle(leverage, 1, maxLev, '#818cf8')}
                />
              </div>
            </div>

            <div className="ps-recess ps-mesh p-5 md:p-6">
              <div className="flex items-center justify-between mb-4 gap-3">
                <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#cbd5e1]">
                  Net PnL vs. underlying move
                </h3>
                <span className="ps-tag ps-tag-muted">Estimate · pre-sign</span>
              </div>
              <PayoffChart curve={simulation.curve} />
            </div>

            <div className="ps-card p-5 flex flex-wrap items-center justify-between gap-5">
              <div>
                <div className="ps-label">Phoenix liquidation price</div>
                <div className="ps-display-sm text-[#fbbf24] mt-1 num">
                  ${simulation.liquidationPrice.toFixed(2)}{' '}
                  <span className="text-[14px] text-[#8b95a5] font-semibold">(−{simulation.distanceToLiqPct.toFixed(1)}%)</span>
                </div>
              </div>
              <div>
                <div className="ps-label">Max pm-AMM payout</div>
                <div className="ps-display-sm text-[#34d399] mt-1 num">+${simulation.pmMaxPayout.toFixed(2)}</div>
              </div>
              <button
                onClick={() => setPreviewOpen(true)}
                disabled={!executable && publicKey !== null}
                className="ps-pill ps-btn-mint h-12 px-6 text-sm"
              >
                <ShieldAlert className="w-4 h-4" />
                {executable ? 'Inspect risk & sign' : 'Preview risk'}
              </button>
            </div>

            {publicKey && (
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-[12px] font-medium text-[#8b95a5] num">
                <span>USDG balance {usdgBalance === null ? '…' : usdgBalance.toFixed(2)}</span>
                {!selected.onchain && <span className="ps-tag ps-tag-amber">Demo market · preview only</span>}
                {selected.onchain && selected.resolvedOrExpired && <span className="ps-tag ps-tag-amber">This market is closed</span>}
              </div>
            )}

            {status && (
              <div
                className={`rounded-[20px] p-4 text-[13px] font-medium ${
                  status.kind === 'ok' ? 'bg-emerald-400/10 text-[#a7f3d0]' : 'bg-rose-400/10 text-[#fecdd3]'
                }`}
              >
                <p className="break-words">{status.text}</p>
                {status.sig && (
                  <a
                    href={explorerTxUrl(status.sig)}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 font-semibold text-[#34d399] hover:underline"
                  >
                    View on Solana Explorer <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          {positions.length > 0 && (
            <button
              onClick={() => setDrawerOpen(true)}
              className="ps-card w-full p-5 text-left text-[14px] font-medium text-[#e2e8f0] hover:bg-[#1e232c]"
            >
              <span className="font-bold text-[#34d399]">{positions.length}</span> execution
              {positions.length === 1 ? '' : 's'} saved in this browser. Open My positions →
            </button>
          )}
        </section>
      </main>

      <footer className="max-w-7xl mx-auto w-full px-4 pb-10 text-[12px] text-[#5b6472]">
        Devnet only. Estimates are not financial advice. pm-AMM leg executes on-chain; the Phoenix perp leg is recorded as a paired intent.
      </footer>

      <RiskPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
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

      <PositionsDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} positions={positions} onClear={clear} />
    </div>
  );
}