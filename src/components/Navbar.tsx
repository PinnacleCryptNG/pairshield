import { useState } from 'react';
import type { FC } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { Droplets, ListOrdered } from 'lucide-react';
import { requestDevnetSol } from '../lib/devnet';
import { Button } from './Button';
import { LogoMark } from './LogoMark';

interface Props {
  positionCount: number;
  onOpenPositions: () => void;
}

const icon = { size: 18, strokeWidth: 1.6 } as const;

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

  const noteText = note ?? (publicKey ? 'Ready on devnet.' : 'Connect a wallet to sign.');

  return (
    <header className="app-header">
      <div className="app-header-main">
        <div className="brand">
          <LogoMark className="brand-mark" />
          <div className="brand-name">PairShield</div>
        </div>

        <div className="app-header-actions">
          <div className="faucet-wrap">
            <Button tone="ghost" onClick={handleFaucet} disabled={busy} aria-label="Get devnet SOL">
              <Droplets {...icon} className={busy ? 'spin' : undefined} />
              <span className="lbl">{busy ? 'Requesting…' : 'Get devnet SOL'}</span>
            </Button>
          </div>

          <Button tone="ghost" onClick={onOpenPositions} aria-label={`Positions, ${positionCount} saved`}>
            <ListOrdered {...icon} />
            <span className="hide-sm">Positions</span>
            <AnimatePresence initial={false}>
              {positionCount > 0 && (
                <motion.span
                  key={positionCount}
                  className="count-badge num"
                  initial={{ scale: 0.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 18 }}
                >
                  {positionCount}
                </motion.span>
              )}
            </AnimatePresence>
          </Button>

          <div className="ps-wallet">
            <WalletMultiButton />
          </div>
        </div>
      </div>
      <div className="context-bar">
        <span className="status-live">
          <span className="status-dot" />
          Devnet
        </span>
        <span>PREDICT pm-AMM × Phoenix perps</span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={noteText}
            className="context-note"
            role="status"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
          >
            {noteText}
          </motion.span>
        </AnimatePresence>
      </div>
    </header>
  );
};
