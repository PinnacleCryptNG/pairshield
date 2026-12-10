import { useEffect, useRef } from 'react';
import type { FC } from 'react';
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

const icon = { size: 18, strokeWidth: 1.5 } as const;

export const PositionsDrawer: FC<Props> = ({ open, onClose, positions, onClear }) => {
  const panelRef = useRef<HTMLElement>(null);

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

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40">
      <button aria-label="Close positions" onClick={onClose} className="drawer-scrim" />
      <aside ref={panelRef} className="drawer" role="dialog" aria-modal="true" aria-labelledby="positions-title">
        <div className="drawer-head">
          <div style={{ minWidth: 0 }}>
            <h2 id="positions-title">My positions</h2>
            <p className="fine">On-chain activity saved in this browser · devnet</p>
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

          {positions.map((p) => (
            <article key={p.id} className="position">
              <div className="position-top">
                <p>{p.marketTitle}</p>
                <span className="chip">{p.stance}</span>
              </div>
              <div className="pos-meta num">
                <span>pm-AMM {formatUsd(p.pmUsdc)}</span>
                <span>
                  {p.perpDirection} {p.perpSymbol} {p.leverage}x
                </span>
                <span>Margin {formatUsd(p.perpMarginUsdc)}</span>
                <span className="fine">{new Date(p.createdAt).toLocaleString()}</span>
              </div>
              <TextLink
                className="sig-link num"
                href={explorerTxUrl(p.signature)}
                target="_blank"
                rel="noreferrer"
              >
                <span>
                  {p.signature.slice(0, 16)}…{p.signature.slice(-12)}
                </span>
                <ExternalLink {...icon} />
              </TextLink>
            </article>
          ))}
        </div>

        {positions.length > 0 && (
          <div className="drawer-foot">
            <Button tone="quiet" className="btn-block" onClick={onClear}>
              Clear local history
            </Button>
          </div>
        )}
      </aside>
    </div>
  );
};
