import { useCallback, useEffect, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { formatUsd } from '../lib/format';

interface TractionEdgeBarProps {
  onSelectPreset?: (amountUsd: number) => void;
  selectedAmount?: number;
  impliedProb?: number;
  perpNotional?: number;
}

export function TractionEdgeBar({
  onSelectPreset,
  selectedAmount = 25,
  impliedProb = 0.62,
  perpNotional = 250,
}: TractionEdgeBarProps) {
  const { connection } = useConnection();
  const { publicKey } = useWallet();

  const [liveSlot, setLiveSlot] = useState<number | null>(null);
  const [verifiedHedges, setVerifiedHedges] = useState<number>(0);
  const [walletTxs, setWalletTxs] = useState<number | null>(null);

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

  const hedgeSpend = Math.max(1, Number(selectedAmount) || 25);
  const safeProb = Math.min(0.95, Math.max(0.05, impliedProb));
  const tokensMinted = +(hedgeSpend / safeProb).toFixed(2);
  const netOffset = +(tokensMinted - hedgeSpend).toFixed(2);
  const coveragePct = Math.min(100, +((tokensMinted / Math.max(1, perpNotional)) * 100).toFixed(0));

  return (
    <div className="status-strip" role="status">
      <div className="status-track">
        <span className="status-live">
          <span className="status-dot" />
          RPC Live {liveSlot ? `#${liveSlot.toLocaleString()}` : ''}
        </span>
        <span>
          pm-AMM: <strong className="status-strong num">EvWE…5yV</strong>
        </span>
        <span>
          Verified Hedges: <strong className="status-strong num">{verifiedHedges}</strong>
        </span>
        {walletTxs !== null && (
          <span>
            Wallet Devnet Txs: <strong className="status-strong num">{walletTxs}</strong>
          </span>
        )}
        <span>
          Est. Offset:{' '}
          <strong className="num gain">
            +{formatUsd(netOffset)} USDG ({coveragePct}% shield)
          </strong>
        </span>
        {onSelectPreset && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span>Quick Size:</span>
            {[10, 25, 50].map((amt) => (
              <button
                key={amt}
                type="button"
                className="btn"
                data-tone={hedgeSpend === amt ? 'accent' : 'ghost'}
                onClick={() => onSelectPreset(amt)}
              >
                ${amt}
              </button>
            ))}
          </span>
        )}
      </div>
    </div>
  );
}
