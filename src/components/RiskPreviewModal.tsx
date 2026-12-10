import { useEffect, useRef } from 'react';
import type { FC } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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

const icon = { size: 18, strokeWidth: 1.6 } as const;
const EASE = [0.22, 1, 0.36, 1] as const;

function Bar({ value, max, label, delay, reduce }: { value: number; max: number; label: string; delay: number; reduce: boolean | null }) {
  const frac = Math.min(1, Math.abs(value) / (max || 1));
  return (
    <div className="sbar">
      <div className="sbar-row">
        <span>{label}</span>
        <span className={pnlClass(value)}>{formatSignedUsd(value)}</span>
      </div>
      <div className="sbar-track">
        <motion.span
          className={`sbar-fill ${value >= 0 ? 'pos' : 'neg'}`}
          style={{ width: `${frac * 50}%` }}
          initial={reduce ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.6, delay, ease: EASE }}
        />
      </div>
    </div>
  );
}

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
  const reduce = useReducedMotion();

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

  const max = Math.max(1, ...sim.scenarios.flatMap((s) => [Math.abs(s.perpPnl), Math.abs(s.pmPnl)]));
  const base = perpSymbol.replace('-PERP', '');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="scrim"
          onMouseDown={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2 }}
        >
          <motion.div
            ref={panelRef}
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="risk-title"
            onMouseDown={(event) => event.stopPropagation()}
            initial={reduce ? false : { opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            <div className="modal-head">
              <div>
                <h2 id="risk-title">Pre-sign risk guard</h2>
                <p className="fine">Both legs, every outcome, before your wallet opens.</p>
              </div>
              <Button tone="ghost" className="btn-icon" onClick={onClose} aria-label="Close">
                <X {...icon} />
              </Button>
            </div>

            <div className="legs-pair">
              <div data-leg="iris">
                <span className="k">pm-AMM leg</span>
                <span className="v num">Mint YES + NO for {formatUsd(sim.pmAllocationUsdc)} USDG</span>
                <span className="s num">
                  Thesis {userStance} at {(sim.pmSideProbability * 100).toFixed(0)}¢ implied
                </span>
              </div>
              <div data-leg="ember">
                <span className="k">Phoenix perp leg</span>
                <span className="v num">
                  {perpDirection} {base} {leverage}x
                </span>
                <span className="s num">{formatUsd(sim.perpMarginUsdc)} margin</span>
              </div>
            </div>

            <div className="liq-row">
              <span className="label">Estimated liquidation price</span>
              <strong className="num">
                {formatUsd(sim.liquidationPrice)} <span className="loss">({formatPct(-sim.distanceToLiqPct)})</span>
              </strong>
            </div>
            <p className="fine" style={{ marginTop: 10 }}>
              Route: {PHOENIX_ROUTE.router}. {PHOENIX_ROUTE.note}
            </p>

            {sim.safetyWarning && (
              <div className="notice notice-row">
                <AlertTriangle {...icon} />
                <span>{sim.safetyWarning}</span>
              </div>
            )}

            {!executable && (
              <p className="notice">This is a demo market. Only live pm-AMM markets on devnet can be executed.</p>
            )}

            <h3 className="matrix-title">Outcome payoff, {eventTitle}</h3>
            <div role="list" aria-label={`Outcome payoff matrix, ${eventTitle}`}>
              {sim.scenarios.map((s, i) => (
                <motion.div
                  role="listitem"
                  className="scenario"
                  key={s.label}
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.12 + i * 0.08, ease: EASE }}
                >
                  <div className="scenario-top">
                    <span>{s.label}</span>
                    <strong className={pnlClass(s.netPnl)}>Net {formatSignedUsd(s.netPnl)}</strong>
                  </div>
                  <div className="scenario-bars">
                    <Bar value={s.perpPnl} max={max} label="Perp" delay={0.2 + i * 0.08} reduce={reduce} />
                    <Bar value={s.pmPnl} max={max} label="pm-AMM" delay={0.26 + i * 0.08} reduce={reduce} />
                  </div>
                </motion.div>
              ))}
            </div>
            <p className="fine" style={{ marginTop: 8 }}>
              Estimates assume the event resolves in the direction of the underlying move and no pm-AMM slippage.
            </p>

            <AnimatePresence>
              {error && (
                <motion.div
                  className="notice loss"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            <div className="modal-actions">
              <Button tone="ghost" onClick={onClose}>
                Edit size
              </Button>
              <Button tone="accent" onClick={onConfirm} disabled={submitting || !executable}>
                {submitting ? 'Signing on Solana…' : 'Confirm & sign'}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
