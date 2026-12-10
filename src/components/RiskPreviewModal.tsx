import { useEffect, useRef } from 'react';
import type { FC } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { StrategySimulation } from '../lib/riskEngine';
import { PHOENIX_ROUTE } from '../lib/phoenix';
import { formatPct, formatSignedUsd, formatUsd, pnlClass } from '../lib/format';
import { Button } from './Button';

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  submitting: boolean;
  executable: boolean;
  eventTitle: string;
  perpSymbol: string;
  perpDirection: 'LONG' | 'SHORT';
  userStance: 'YES' | 'NO';
  leverage: number;
  sim: StrategySimulation;
  error: string | null;
}

const icon = { size: 18, strokeWidth: 1.5 } as const;

export const RiskPreviewModal: FC<Props> = ({
  open,
  onClose,
  onConfirm,
  submitting,
  executable,
  eventTitle,
  perpSymbol,
  perpDirection,
  userStance,
  leverage,
  sim,
  error,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const root = panelRef.current;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = () =>
      root
        ? [...root.querySelectorAll<HTMLElement>('button, a, input, [href], [tabindex]:not([tabindex="-1"])')].filter(
            (el) => !el.hasAttribute('disabled')
          )
        : [];

    focusable()[0]?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !root) return;
      const items = focusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="scrim" onMouseDown={onClose}>
      <div
        ref={panelRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="risk-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="risk-title">Pre-sign risk guard</h2>
          <Button tone="ghost" className="btn-icon" onClick={onClose} aria-label="Close">
            <X {...icon} />
          </Button>
        </div>

        <dl className="defs">
          <div>
            <dt>1. pm-AMM leg</dt>
            <dd className="num">Mint YES + NO for {formatUsd(sim.pmAllocationUsdc)} USDG</dd>
          </div>
          <div>
            <dt>Your thesis</dt>
            <dd className="num">
              {userStance} · {(sim.pmSideProbability * 100).toFixed(0)}¢ implied
            </dd>
          </div>
          <div>
            <dt>2. Phoenix perp leg</dt>
            <dd className="num">
              {perpDirection} {perpSymbol} · {leverage}x · {formatUsd(sim.perpMarginUsdc)} margin
            </dd>
          </div>
          <div>
            <dt>Est. liquidation price</dt>
            <dd className="num">
              {formatUsd(sim.liquidationPrice)}{' '}
              <span className="loss">({formatPct(-sim.distanceToLiqPct)})</span>
            </dd>
          </div>
        </dl>
        <p className="fine" style={{ marginTop: 10 }}>
          Route: {PHOENIX_ROUTE.router}. {PHOENIX_ROUTE.note}
        </p>

        {sim.safetyWarning && (
          <div className="notice notice-row">
            <AlertTriangle {...icon} className="shrink-0" />
            <span>{sim.safetyWarning}</span>
          </div>
        )}

        {!executable && (
          <p className="notice">This is a demo market. Only live pm-AMM markets on devnet can be executed.</p>
        )}

        <h3 className="matrix-title">Outcome payoff matrix · {eventTitle}</h3>
        <div role="table" aria-label={`Outcome payoff matrix, ${eventTitle}`}>
          <div className="matrix-row matrix-head" role="row">
            <span role="columnheader">Scenario</span>
            <span className="matrix-num" role="columnheader">Perp</span>
            <span className="matrix-num" role="columnheader">pm-AMM</span>
            <span className="matrix-num" role="columnheader">Net</span>
          </div>
          {sim.scenarios.map((s) => (
            <div className="matrix-row" role="row" key={s.label}>
              <span className="matrix-label" role="cell" title={s.label}>
                {s.label}
              </span>
              <span className={`matrix-num c-perp ${pnlClass(s.perpPnl)}`} role="cell">
                {formatSignedUsd(s.perpPnl)}
              </span>
              <span className={`matrix-num c-pm ${pnlClass(s.pmPnl)}`} role="cell">
                {formatSignedUsd(s.pmPnl)}
              </span>
              <span className={`matrix-num c-net ${pnlClass(s.netPnl)}`} role="cell">
                {formatSignedUsd(s.netPnl)}
              </span>
            </div>
          ))}
        </div>
        <p className="fine" style={{ marginTop: 8 }}>
          Estimates assume the event resolves in the direction of the underlying move and no pm-AMM slippage.
        </p>

        {error && <div className="notice loss">{error}</div>}

        <div className="modal-actions">
          <Button tone="ghost" onClick={onClose}>
            Edit size
          </Button>
          <Button tone="accent" onClick={onConfirm} disabled={submitting || !executable}>
            {submitting ? 'Signing on Solana…' : 'Confirm & sign'}
          </Button>
        </div>
      </div>
    </div>
  );
};
