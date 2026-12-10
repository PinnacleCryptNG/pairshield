import { useEffect, useRef } from 'react';
import type { FC } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { StrategySimulation } from '../lib/riskEngine';
import { PHOENIX_ROUTE } from '../lib/phoenix';
import { formatPct, formatSignedUsd, formatUsd, pnlClass } from '../lib/format';
import { Button } from './Button';
import { IconAlert, IconClose, IconOutcome, IconPerp, IconPlus, IconShieldSign, IconTarget } from './Icons';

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

    root?.focus({ preventScroll: true });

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
  const dir = perpDirection === 'LONG' ? 'Long' : 'Short';
  // Where entry sits on a track that runs from liquidation to a 2x-distance cushion on the far side.
  const liqDist = Math.min(100, sim.distanceToLiqPct);
  const entryPos = 50;
  const stagger = (i: number) => (reduce ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: 0.08 + i * 0.06, ease: EASE } });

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
            tabIndex={-1}
            onMouseDown={(event) => event.stopPropagation()}
            initial={reduce ? false : { opacity: 0, y: 48, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 32, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          >
            <span className="sheet-grip" aria-hidden="true" />
            <div className="modal-body">
              <div className="modal-head">
                <span className="modal-badge">
                  <IconShieldSign size={22} />
                </span>
                <div className="modal-titles">
                  <h2 id="risk-title">Pre-sign risk guard</h2>
                  <p className="fine">Both legs, every outcome, before your wallet opens.</p>
                </div>
                <button type="button" className="icon-btn icon-only" onClick={onClose} aria-label="Close">
                  <IconClose size={18} />
                </button>
              </div>

              <motion.div className="tx-pair" {...stagger(0)}>
                <div className="tx-leg" data-leg="iris">
                  <div className="tx-leg-top">
                    <span className="leg-icon sm">
                      <IconOutcome size={18} />
                    </span>
                    <span className="tx-leg-k">Leg 1, pm-AMM</span>
                  </div>
                  <span className="tx-leg-v num">{formatUsd(sim.pmAllocationUsdc)}</span>
                  <span className="tx-leg-s">Mint YES + NO in USDG</span>
                  <dl className="tx-rows num">
                    <div>
                      <dt>Thesis</dt>
                      <dd>{userStance}</dd>
                    </div>
                    <div>
                      <dt>Implied</dt>
                      <dd>{(sim.pmSideProbability * 100).toFixed(0)}¢</dd>
                    </div>
                    <div>
                      <dt>Pays if right</dt>
                      <dd className="gain">+{formatUsd(sim.pmMaxPayout)}</dd>
                    </div>
                  </dl>
                </div>

                <span className="tx-fuse" aria-hidden="true">
                  <IconPlus size={14} />
                  <span>1 tx</span>
                </span>

                <div className="tx-leg" data-leg="ember">
                  <div className="tx-leg-top">
                    <span className="leg-icon sm">
                      <IconPerp size={18} />
                    </span>
                    <span className="tx-leg-k">Leg 2, Phoenix perp</span>
                  </div>
                  <span className="tx-leg-v num">
                    {dir} {base} {leverage}x
                  </span>
                  <span className="tx-leg-s num">{formatUsd(sim.perpMarginUsdc)} margin</span>
                  <dl className="tx-rows num">
                    <div>
                      <dt>Entry</dt>
                      <dd>{formatUsd(sim.entryPrice)}</dd>
                    </div>
                    <div>
                      <dt>Notional</dt>
                      <dd>{formatUsd(sim.perpNotionalUsdc)}</dd>
                    </div>
                    <div>
                      <dt>Liquidation</dt>
                      <dd className="loss">{formatUsd(sim.liquidationPrice)}</dd>
                    </div>
                  </dl>
                </div>
              </motion.div>

              <motion.div className="liq-card" {...stagger(1)}>
                <div className="liq-top">
                  <span className="liq-k">
                    <IconTarget size={16} /> Distance to liquidation
                  </span>
                  <strong className="num loss">{formatPct(-sim.distanceToLiqPct)}</strong>
                </div>
                <div className="liq-track" data-dir={perpDirection}>
                  <motion.span
                    className="liq-zone"
                    initial={reduce ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.7, delay: 0.2, ease: EASE }}
                    style={{ width: `${entryPos}%` }}
                  />
                  <span className="liq-pin liq" style={{ left: perpDirection === 'LONG' ? '0%' : '100%' }} />
                  <span className="liq-pin entry" style={{ left: `${entryPos}%` }} />
                </div>
                <div className="liq-ends num">
                  {perpDirection === 'LONG' ? (
                    <>
                      <span className="loss">Liq {formatUsd(sim.liquidationPrice)}</span>
                      <span>Entry {formatUsd(sim.entryPrice)}</span>
                      <span />
                    </>
                  ) : (
                    <>
                      <span />
                      <span>Entry {formatUsd(sim.entryPrice)}</span>
                      <span className="loss">Liq {formatUsd(sim.liquidationPrice)}</span>
                    </>
                  )}
                </div>
                <p className="fine">
                  A {liqDist.toFixed(1)}% move against the perp closes it. Route: {PHOENIX_ROUTE.router}. {PHOENIX_ROUTE.note}
                </p>
              </motion.div>

              {sim.safetyWarning && (
                <div className="notice notice-row">
                  <IconAlert size={18} />
                  <span>{sim.safetyWarning}</span>
                </div>
              )}

              {!executable && (
                <p className="notice">This is a demo market. Only live pm-AMM markets on devnet can be executed.</p>
              )}

              <h3 className="matrix-title">
                Outcomes <span className="fine">{eventTitle}</span>
              </h3>
              <div className="scenarios" role="list" aria-label={`Outcome payoff matrix, ${eventTitle}`}>
                {sim.scenarios.map((s, i) => (
                  <motion.div role="listitem" className="scenario" data-net={s.netPnl >= 0 ? 'gain' : 'loss'} key={s.label} {...stagger(2 + i)}>
                    <div className="scenario-top">
                      <span>{s.label}</span>
                      <strong className={pnlClass(s.netPnl)}>{formatSignedUsd(s.netPnl)}</strong>
                    </div>
                    <div className="scenario-bars">
                      <Bar value={s.perpPnl} max={max} label="Perp" delay={0.25 + i * 0.08} reduce={reduce} />
                      <Bar value={s.pmPnl} max={max} label="pm-AMM" delay={0.3 + i * 0.08} reduce={reduce} />
                    </div>
                  </motion.div>
                ))}
              </div>
              <p className="fine" style={{ marginTop: 10 }}>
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
            </div>

            <div className="modal-actions">
              <Button tone="ghost" onClick={onClose}>
                Edit size
              </Button>
              <Button tone="accent" className="btn-sign" onClick={onConfirm} disabled={submitting || !executable}>
                <IconShieldSign size={18} />
                {submitting ? 'Signing on Solana…' : 'Confirm & sign'}
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
