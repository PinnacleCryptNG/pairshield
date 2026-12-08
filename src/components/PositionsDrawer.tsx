import type { FC } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { PositionRecord } from '../lib/positions';
import { explorerTxUrl } from '../lib/devnet';

interface Props {
  open: boolean;
  onClose: () => void;
  positions: PositionRecord[];
  onClear: () => void;
}

export const PositionsDrawer: FC<Props> = ({ open, onClose, positions, onClear }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40">
      <button aria-label="Close positions" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <aside className="absolute right-3 top-3 bottom-3 w-[calc(100%-1.5rem)] max-w-md rounded-[28px] bg-[#13161c] shadow-[0_16px_36px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 h-20">
          <div>
            <div className="font-semibold text-white">My positions</div>
            <div className="text-[12px] text-[#8b95a5]">On-chain activity saved in this browser · devnet</div>
          </div>
          <button onClick={onClose} className="ps-icon-btn" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-3">
          {positions.length === 0 && (
            <div className="ps-card p-5 text-sm text-[#8b95a5]">
              No executions yet. Connect a wallet, pick a live market, and sign your first pm-AMM mint.
            </div>
          )}

          {positions.map((p) => (
            <div key={p.id} className="ps-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-[#f1f5f9] font-semibold leading-snug">{p.marketTitle}</p>
                <span className="ps-tag ps-tag-emerald shrink-0">{p.stance}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[12px] font-semibold num text-[#cbd5e1]">
                <span>pm-AMM ${p.pmUsdc.toFixed(2)}</span>
                <span>
                  {p.perpDirection} {p.perpSymbol} {p.leverage}x
                </span>
                <span>Margin ${p.perpMarginUsdc.toFixed(2)}</span>
                <span className="text-[#8b95a5] font-medium">{new Date(p.createdAt).toLocaleString()}</span>
              </div>
              <a
                href={explorerTxUrl(p.signature)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between rounded-full bg-[#101318] px-4 py-2 text-[12px] font-semibold num text-[#cbd5e1] hover:text-[#34d399]"
              >
                <span>
                  {p.signature.slice(0, 16)}…{p.signature.slice(-12)}
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>

        {positions.length > 0 && (
          <div className="p-4">
            <button onClick={onClear} className="ps-pill ps-pill-frost w-full h-10 text-[13px] text-[#8b95a5] hover:text-[#fda4af]">
              Clear local history
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
