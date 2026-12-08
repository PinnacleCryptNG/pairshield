import { useState } from 'react';
import type { FC } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { Droplets, ListOrdered, ShieldCheck } from 'lucide-react';
import { requestDevnetSol } from '../lib/devnet';

interface Props {
  positionCount: number;
  onOpenPositions: () => void;
}

export const Navbar: FC<Props> = ({ positionCount, onOpenPositions }) => {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const handleFaucet = async () => {
    if (!publicKey) {
      setNote('Connect a wallet first.');
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      await requestDevnetSol(connection, publicKey, 1);
      setNote('+1 devnet SOL received.');
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Faucet failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 px-4 pt-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 rounded-[28px] bg-[#13161c]/85 backdrop-blur-xl px-4 py-3 shadow-[0_16px_36px_rgba(0,0,0,0.45)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 shrink-0 rounded-[14px] bg-emerald-500/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-center text-emerald-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold tracking-[-0.01em] text-white leading-tight">PairShield</div>
            <div className="hidden md:block text-[12px] text-[#8b95a5] leading-tight">
              PREDICT pm-AMM × Phoenix Perps · Solana devnet
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex flex-col items-end">
            <button
              onClick={handleFaucet}
              disabled={busy}
              className="ps-pill ps-pill-indigo-glass h-[38px] px-4 text-[13px]"
            >
              <Droplets className="w-3.5 h-3.5" />
              {busy ? 'Requesting…' : 'Get Devnet SOL'}
            </button>
            <span className="text-[11px] text-[#8b95a5] mt-1 max-w-[240px] text-right">
              {note ?? (publicKey ? 'Ready on devnet.' : 'Connect a wallet first.')}
            </span>
          </div>

          <button onClick={onOpenPositions} className="ps-pill ps-pill-frost h-[38px] px-4 text-[13px] relative">
            <ListOrdered className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Positions</span>
            {positionCount > 0 && (
              <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-emerald-400 text-[#052e1f] text-[11px] font-bold flex items-center justify-center">
                {positionCount}
              </span>
            )}
          </button>

          <div className="ps-wallet">
            <WalletMultiButton />
          </div>
        </div>
      </div>
    </header>
  );
};
