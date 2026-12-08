import React, { useState, useEffect, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';

interface TractionEdgeBarProps {
  onSelectPreset?: (amountUsd: number) => void;
  selectedAmount?: number;
  impliedProb?: number;
  perpNotional?: number;
}

export const TractionEdgeBar: React.FC<TractionEdgeBarProps> = ({
  onSelectPreset,
  selectedAmount = 25,
  impliedProb = 0.62,
  perpNotional = 250,
}) => {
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
    } catch {}
    setVerifiedHedges(localCount);

    try {
      const slot = await connection.getSlot('confirmed');
      setLiveSlot(slot);
    } catch {}

    if (publicKey) {
      try {
        const sigs = await connection.getSignaturesForAddress(publicKey, { limit: 50 });
        setWalletTxs(sigs.filter((s) => !s.err).length);
      } catch {}
    } else {
      setWalletTxs(null);
    }
  }, [connection, publicKey]);

  useEffect(() => {
    syncRealStats();
    const interval = setInterval(syncRealStats, 15000);
    return () => clearInterval(interval);
  }, [syncRealStats]);

  const hedgeSpend = Math.max(1, Number(selectedAmount) || 25);
  const safeProb = Math.min(0.95, Math.max(0.05, impliedProb));
  const tokensMinted = +(hedgeSpend / safeProb).toFixed(2);
  const netOffset = +(tokensMinted - hedgeSpend).toFixed(2);
  const coveragePct = Math.min(100, +((tokensMinted / Math.max(1, perpNotional)) * 100).toFixed(0));

  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        padding: '6px 24px',
        background: 'rgba(10, 15, 28, 0.78)',
        borderBottom: '1px solid rgba(51, 65, 85, 0.55)',
        fontSize: '11.5px',
        color: '#94a3b8',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: '#34d399', fontWeight: 600 }}>
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              background: '#34d399',
              display: 'inline-block',
            }}
          />
          RPC Live {liveSlot ? `#${liveSlot.toLocaleString()}` : ''}
        </span>
        <span>
          pm-AMM: <strong style={{ color: '#e2e8f0', fontFamily: 'monospace' }}>EvWE…5yV</strong>
        </span>
        <span>
          Verified Hedges: <strong style={{ color: '#f8fafc' }}>{verifiedHedges}</strong>
        </span>
        {walletTxs !== null && (
          <span>
            Wallet Devnet Txs: <strong style={{ color: '#38bdf8' }}>{walletTxs}</strong>
          </span>
        )}
        <span>
          Est. Offset: <strong style={{ color: '#34d399' }}>+${netOffset} USDG ({coveragePct}% shield)</strong>
        </span>
      </div>

      {onSelectPreset && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '11px', color: '#64748b' }}>Quick Size:</span>
          {[10, 25, 50].map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => onSelectPreset(amt)}
              style={{
                padding: '2px 8px',
                borderRadius: '5px',
                border: hedgeSpend === amt ? '1px solid #10b981' : '1px solid rgba(148, 163, 184, 0.25)',
                background: hedgeSpend === amt ? 'rgba(16, 185, 129, 0.18)' : 'rgba(15, 23, 42, 0.7)',
                color: hedgeSpend === amt ? '#34d399' : '#cbd5e1',
                fontWeight: 600,
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              ${amt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
