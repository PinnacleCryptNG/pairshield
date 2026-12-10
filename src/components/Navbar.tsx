import { useState } from 'react';
import type { FC } from 'react';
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

const icon = { size: 18, strokeWidth: 1.5 } as const;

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

  const noteText = note ?? (publicKey ? 'Ready on devnet.' : 'Connect a wallet first.');

  const faucet = (
    <Button tone="ghost" onClick={handleFaucet} disabled={busy}>
      <Droplets {...icon} />
      {busy ? 'Requesting…' : 'Get Devnet SOL'}
    </Button>
  );

  return (
    <header className="app-header">
      <div className="app-header-main">
        <div className="brand">
          <LogoMark className="brand-mark" />
          <div className="brand-text">
            <div className="brand-name">PairShield</div>
            <div className="brand-sub" title="PREDICT pm-AMM × Phoenix Perps · Solana devnet">
              PREDICT pm-AMM × Phoenix Perps · Solana devnet
            </div>
          </div>
        </div>

        <div className="app-header-actions">
          <div className="faucet-wrap">
            {faucet}
            <p className="faucet-note">{noteText}</p>
          </div>

          <Button tone="ghost" onClick={onOpenPositions} aria-label={`Positions, ${positionCount} saved`}>
            <ListOrdered {...icon} />
            <span className="hide-sm">Positions</span>
            {positionCount > 0 && <span className="num">{positionCount}</span>}
          </Button>

          <div className="ps-wallet">
            <WalletMultiButton />
          </div>
        </div>
      </div>
      <div className="header-faucet">
        {faucet}
        <p className="faucet-note">{noteText}</p>
      </div>
    </header>
  );
};
