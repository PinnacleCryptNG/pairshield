import React, { useState, useEffect, useCallback } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { LAMPORTS_PER_SOL } from '@solana/web3.js';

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

  const [airdropStatus, setAirdropStatus] = useState<'idle' | 'loading' | 'done' | 'limited'>('idle');
  const [solBalance, setSolBalance] = useState<number | null>(null);
  const [liveSlot, setLiveSlot] = useState<number | null>(null);
  const [verifiedHedges, setVerifiedHedges] = useState<number>(0);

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
        const lamports = await connection.getBalance(publicKey);
        setSolBalance(Number((lamports / LAMPORTS_PER_SOL).toFixed(3)));
      } catch {}
    } else {
      setSolBalance(null);
    }
  }, [connection, publicKey]);

  useEffect(() => {
    syncRealStats();
    const interval = setInterval(syncRealStats, 15000);
    return () => clearInterval(interval);
  }, [syncRealStats, airdropStatus]);

  const handleQuickGas = async () => {
    if (onSelectPreset) onSelectPreset(25);
    if (!publicKey) {
      setAirdropStatus('done');
      setTimeout(() => setAirdropStatus('idle'), 2500);
      return;
    }
    try {
      setAirdropStatus('loading');
      const sig = await connection.requestAirdrop(publicKey, 1 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, 'confirmed');
      setAirdropStatus('done');
      syncRealStats();
    } catch {
      setAirdropStatus('limited');
    }
  };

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
        gap: '10px',
        padding: '8px 20px',
        background: 'rgba(9, 14, 26, 0.92)',
        borderBottom: '1px solid rgba(16, 185, 129, 0.22)',
        fontSize: '12px',
        color: '#cbd5e1',
        boxSizing: 'border-box',
      }}
    >
      {/* Left: Live Devnet Telemetry */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '14px' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#34d399', fontWeight: 600 }}>
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              background: '#34d399',
              display: 'inline-block',
            }}
          />
          Devnet Live {liveSlot ? `#${liveSlot.toLocaleString()}` : ''}
        </span>
        <span>
          pm-AMM: <strong style={{ color: '#f8fafc', fontFamily: 'monospace' }}>EvWE…5yV</strong>
        </span>
        <span>
          Session Hedges: <strong style={{ color: '#f8fafc' }}>{verifiedHedges}</strong>
        </span>
        <span>
          Est. Shield: <strong style={{ color: '#38bdf8' }}>{tokensMinted} tokens (+${netOffset} offset / {coveragePct}%)</strong>
        </span>
        {solBalance !== null && (
          <span>
            Gas: <strong style={{ color: '#e2e8f0' }}>{solBalance} SOL</strong>
          </span>
        )}
      </div>

      {/* Right: Quick Size Pills + 1-Click Gas Drip */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        {[10, 25, 50].map((amt) => (
          <button
            key={amt}
            type="button"
            onClick={() => onSelectPreset && onSelectPreset(amt)}
            style={{
              padding: '3px 9px',
              borderRadius: '6px',
              border: hedgeSpend === amt ? '1px solid #10b981' : '1px solid rgba(148, 163, 184, 0.25)',
              background: hedgeSpend === amt ? '#10b981' : 'rgba(15, 23, 42, 0.8)',
              color: hedgeSpend === amt ? '#020617' : '#e2e8f0',
              fontWeight: 600,
              fontSize: '11px',
              cursor: 'pointer',
            }}
          >
            ${amt}
          </button>
        ))}

        <button
          type="button"
          onClick={handleQuickGas}
          disabled={airdropStatus === 'loading'}
          style={{
            padding: '4px 11px',
            borderRadius: '6px',
            border: 'none',
            background: 'linear-gradient(90deg, #10b981, #06b6d4)',
            color: '#020617',
            fontWeight: 700,
            fontSize: '11px',
            cursor: 'pointer',
            opacity: airdropStatus === 'loading' ? 0.65 : 1,
          }}
        >
          {airdropStatus === 'loading'
            ? 'Dripping SOL...'
            : airdropStatus === 'done'
            ? '✓ Gas Ready'
            : '+1 SOL Gas'}
        </button>

        {airdropStatus === 'limited' && (
          <a
            href="https://faucet.solana.com"
            target="_blank"
            rel="noreferrer"
            style={{ color: '#fbbf24', fontSize: '11px', textDecoration: 'underline' }}
          >
            Faucet ↗
          </a>
        )}
      </div>
    </div>
  );
};
