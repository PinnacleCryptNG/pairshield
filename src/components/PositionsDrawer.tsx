import { useEffect, useRef } from 'react';
import type { FC } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ExternalLink, X } from 'lucide-react';
import type { PositionRecord } from '../lib/positions';
import { explorerTxUrl } from '../lib/devnet';
import { formatUsd } from '../lib/format';
import { Button, TextLink } from './Button';

interface Props {
  open: boolean;
  onClose: () => void;
  positions: PositionRecord[];
  onClear: () => void;
}

const icon = { size: 18, strokeWidth: 1.6 } as const;

export const PositionsDrawer: FC<Props> = ({ open, onClose, positions, onClear }) => {
  const panelRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const root = panelRef.current;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () =>
      root
        ? [...root.querySelectorAll<HTMLElement>('button, a, [href], [tabindex]:not([tabindex="-1"])')].filter(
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
      const inside = root.contains(document.activeElement);
      if (!inside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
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

  return (
    <AnimatePresence>
      {open && (
        <div className="drawer-root">
          <motion.button
            aria-label="Close positions"
            onClick={onClose}
            className="drawer-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
          />
          <motion.aside
            ref={panelRef}
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="positions-title"
            initial={reduce ? { opacity: 0 } : { x: '100%' }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 38 }}
          >
            <div className="drawer-head">
              <div style={{ minWidth: 0 }}>
                <h2 id="positions-title">My positions</h2>
                <p className="fine">On-chain activity saved in this browser, devnet</p>
              </div>
              <Button tone="ghost" className="btn-icon" onClick={onClose} aria-label="Close">
                <X {...icon} />
              </Button>
            </div>

            <div className="drawer-body">
              {positions.length === 0 && (
                <p className="empty-copy">
                  No executions yet. Connect a wallet, pick a live market, and sign your first pm-AMM mint.
                </p>
              )}

              {positions.map((p, i) => (
                <motion.article
                  key={p.id}
                  className="position"
                  initial={reduce ? false : { opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.35, delay: 0.1 + Math.min(i, 8) * 0.04 }}
                >
                  <div className="position-top">
                    <p>{p.marketTitle}</p>
                    <span className="chip">{p.stance}</span>
                  </div>
                  <div className="pos-legs num">
                    <span className="chip iris">pm-AMM {formatUsd(p.pmUsdc)}</span>
                    <span className="chip ember">
                      {p.perpDirection} {p.perpSymbol.replace('-PERP', '')} {p.leverage}x, {formatUsd(p.perpMarginUsdc)} margin
                    </span>
                  </div>
                  <span className="fine">{new Date(p.createdAt).toLocaleString()}</span>
                  <TextLink className="sig-link num" href={explorerTxUrl(p.signature)} target="_blank" rel="noreferrer">
                    <span>
                      {p.signature.slice(0, 16)}…{p.signature.slice(-12)}
                    </span>
                    <ExternalLink {...icon} />
                  </TextLink>
                </motion.article>
              ))}
            </div>

            {positions.length > 0 && (
              <div className="drawer-foot">
                <Button tone="quiet" className="btn-block" onClick={onClear}>
                  Clear local history
                </Button>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
