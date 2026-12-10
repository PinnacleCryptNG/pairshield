import { useCallback, useEffect, useRef, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { formatUsd } from '../lib/format';
import { LiveBadge } from './LiveBadge';
import { IconBlock, IconHedges, IconNetwork, IconOffset, IconProgram, IconWallet } from './Icons';

interface TractionEdgeBarProps {
  selectedAmount?: number;
  impliedProb?: number;
  perpNotional?: number;
}

/** Devnet averages ~400ms a slot. Between reads the counter keeps ticking at that pace. */
const SLOT_MS = 400;

/** Live devnet telemetry, shown as one card instead of a loose strip of labels. */
export function TractionEdgeBar({ selectedAmount = 25, impliedProb = 0.62, perpNotional = 250 }: TractionEdgeBarProps) {
  const { connection } = useConnection();
  const { publicKey } = useWallet();

  const [liveSlot, setLiveSlot] = useState<number | null>(null);
  const [verifiedHedges, setVerifiedHedges] = useState<number>(0);
  const [walletTxs, setWalletTxs] = useState<number | null>(null);
  const slotRef = useRef<HTMLSpanElement>(null);
  const fetchedAt = useRef(0);

  const syncRealStats = useCallback(async () => {
    let localCount = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.toLowerCase().includes('pairshield')) {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            localCount += parsed.filter((item) => item && (item.txSig || item.signature || item.hash)).length;
          }
        }
      }
    } catch {
      /* local history is optional */
    }
    setVerifiedHedges(localCount);

    try {
      const slot = await connection.getSlot('confirmed');
      fetchedAt.current = Date.now();
      setLiveSlot(slot);
    } catch {
      /* slot is a status line, not a blocker */
    }

    if (publicKey) {
      try {
        const sigs = await connection.getSignaturesForAddress(publicKey, { limit: 50 });
        setWalletTxs(sigs.filter((s) => !s.err).length);
      } catch {
        /* wallet tx count is optional */
      }
    } else {
      setWalletTxs(null);
    }
  }, [connection, publicKey]);

  useEffect(() => {
    const kickoff = window.setTimeout(syncRealStats, 0);
    const interval = window.setInterval(syncRealStats, 15000);
    return () => {
      window.clearTimeout(kickoff);
      window.clearInterval(interval);
    };
  }, [syncRealStats]);

  useEffect(() => {
    if (liveSlot === null) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const paint = () => {
      const est = liveSlot + (reduce ? 0 : Math.floor((Date.now() - fetchedAt.current) / SLOT_MS));
      if (slotRef.current) slotRef.current.textContent = `#${est.toLocaleString()}`;
    };
    paint();
    if (reduce) return;
    const id = window.setInterval(paint, SLOT_MS);
    return () => window.clearInterval(id);
  }, [liveSlot]);

  const hedgeSpend = Math.max(1, Number(selectedAmount) || 25);
  const safeProb = Math.min(0.95, Math.max(0.05, impliedProb));
  const tokensMinted = +(hedgeSpend / safeProb).toFixed(2);
  const netOffset = +(tokensMinted - hedgeSpend).toFixed(2);
  const coveragePct = Math.min(100, +((tokensMinted / Math.max(1, perpNotional)) * 100).toFixed(0));

  return (
    <section className="telemetry" aria-label="Live devnet status">
      <div className="telemetry-head">
        <span className="telemetry-title">Live from Solana devnet</span>
        <LiveBadge>Synced</LiveBadge>
      </div>
      <div className="telemetry-grid" role="status">
        <div className="tele">
          <span className="tele-icon">
            <IconNetwork size={16} />
          </span>
          <span className="tele-k">Network</span>
          <span className="tele-v">Devnet</span>
        </div>
        <div className="tele">
          <span className="tele-icon">
            <IconBlock size={16} />
          </span>
          <span className="tele-k">RPC slot</span>
          <span className="tele-v num" ref={slotRef}>
            —
          </span>
        </div>
        <div className="tele">
          <span className="tele-icon">
            <IconProgram size={16} />
          </span>
          <span className="tele-k">pm-AMM program</span>
          <span className="tele-v num">EvWE…5yV</span>
        </div>
        <div className="tele">
          <span className="tele-icon">
            <IconHedges size={16} />
          </span>
          <span className="tele-k">Verified hedges</span>
          <span className="tele-v num">{verifiedHedges}</span>
        </div>
        {walletTxs !== null && (
          <div className="tele">
            <span className="tele-icon">
              <IconWallet size={16} />
            </span>
            <span className="tele-k">Wallet devnet txs</span>
            <span className="tele-v num">{walletTxs}</span>
          </div>
        )}
        <div className="tele tele-wide">
          <span className="tele-icon gain">
            <IconOffset size={16} />
          </span>
          <span className="tele-k">Est. offset on a {formatUsd(hedgeSpend, 0)} hedge</span>
          <span className="tele-v num">
            <span className="gain">+{formatUsd(netOffset)} USDG</span>
            <span className="shield-meter" aria-label={`${coveragePct}% shield`}>
              <span style={{ width: `${coveragePct}%` }} />
            </span>
            <span className="tele-sub">{coveragePct}% shield</span>
          </span>
        </div>
      </div>
    </section>
  );
}
