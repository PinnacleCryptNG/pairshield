import { useState } from 'react';
import type { FC } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { requestDevnetSol } from '../lib/devnet';
import { LogoMark } from './LogoMark';
import { LiveBadge } from './LiveBadge';
import { preloadAomiChat } from '../lib/aomi';
import { IconBack, IconFaucet, IconPositions, IconSpark } from './Icons';

interface Props {
  positionCount: number;
  onOpenPositions: () => void;
  onAskAomi: () => void;
  aomiOpen: boolean;
  onBack: () => void;
}

export const Navbar: FC<Props> = ({ positionCount, onOpenPositions, onAskAomi, aomiOpen, onBack }) => {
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

  const noteText = note ?? (publicKey ? 'Wallet connected. Ready to sign.' : 'Connect a wallet to sign.');

  return (
    <header className="app-header">
      <div className="app-header-main">
        <div className="header-left">
          <button type="button" className="icon-btn back-btn" onClick={onBack} aria-label="Back to home">
            <IconBack size={18} />
            <span className="lbl">Home</span>
          </button>
          <button type="button" className="brand brand-btn" onClick={onBack} aria-label="PairShield home">
            <LogoMark className="brand-mark" />
            <span className="brand-name">PairShield</span>
          </button>
        </div>

        <div className="app-header-actions">
          <button
            type="button"
            className="icon-btn"
            onClick={handleFaucet}
            disabled={busy}
            aria-label="Get devnet SOL"
            title="Get 1 devnet SOL"
          >
            <IconFaucet size={18} className={busy ? 'bob' : undefined} />
            <span className="lbl">{busy ? 'Requesting…' : 'Devnet SOL'}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onAskAomi}
            onMouseEnter={preloadAomiChat}
            onFocus={preloadAomiChat}
            aria-pressed={aomiOpen}
            aria-label="Ask Aomi"
          >
            <IconSpark size={18} />
            <span className="lbl">Ask Aomi</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onOpenPositions}
            aria-label={`Positions, ${positionCount} saved`}
          >
            <IconPositions size={18} />
            <span className="lbl">Positions</span>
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
          </button>

          <div className="ps-wallet">
            <WalletMultiButton />
          </div>
        </div>
      </div>
      <div className="context-bar">
        <LiveBadge>Devnet</LiveBadge>
        <span className="ctx-legs">
          <i className="i-iris" />
          PREDICT pm-AMM
          <span aria-hidden="true">×</span>
          <i className="i-ember" />
          Phoenix perps
        </span>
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
