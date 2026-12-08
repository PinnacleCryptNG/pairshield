import type { FC } from 'react';
import { AlertTriangle, CheckCircle2, Shield, X } from 'lucide-react';
import type { StrategySimulation } from '../lib/riskEngine';
import { PHOENIX_ROUTE } from '../lib/phoenix';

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

const fmt = (n: number) => `${n >= 0 ? '+' : ''}$${n.toFixed(2)}`;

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
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="ps-bento max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 md:p-7 bg-[#13161c]">
        <div className="flex items-center justify-between pb-4">
          <div className="flex items-center gap-2.5 text-[#34d399] font-semibold">
            <span className="w-9 h-9 rounded-[12px] bg-emerald-500/15 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </span>
            <span>Pre-sign risk guard</span>
          </div>
          <button onClick={onClose} className="ps-icon-btn" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-sm">
          <div className="ps-card p-4 space-y-3">
            <div className="flex justify-between gap-4">
              <span className="text-[#8b95a5] shrink-0">1. pm-AMM leg</span>
              <span className="font-semibold text-white text-right num">
                Mint YES + NO for ${sim.pmAllocationUsdc.toFixed(2)} USDG
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#8b95a5] shrink-0">Your thesis</span>
              <span className="font-semibold text-white text-right num">
                {userStance} · {(sim.pmSideProbability * 100).toFixed(0)}¢ implied
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-[#8b95a5] shrink-0">2. Phoenix perp leg</span>
              <span className="font-semibold text-white text-right num">
                {perpDirection} {perpSymbol} · {leverage}x · ${sim.perpMarginUsdc.toFixed(2)} margin
              </span>
            </div>
            <div className="flex justify-between gap-4 pt-3 border-t border-white/5">
              <span className="text-[#8b95a5] shrink-0">Est. liquidation price</span>
              <span className="font-semibold text-[#fbbf24] text-right num">
                ${sim.liquidationPrice.toFixed(2)} (-{sim.distanceToLiqPct.toFixed(1)}%)
              </span>
            </div>
            <p className="text-[11px] text-[#8b95a5] pt-1">
              Route: {PHOENIX_ROUTE.router}. {PHOENIX_ROUTE.note}
            </p>
          </div>

          {sim.safetyWarning && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-[18px] bg-amber-400/10 text-[#fbbf24] text-xs font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{sim.safetyWarning}</span>
            </div>
          )}

          {!executable && (
            <div className="p-3.5 rounded-[18px] bg-[#1a1e26] text-[#cbd5e1] text-xs font-medium">
              This is a demo market. Only live pm-AMM markets on devnet can be executed.
            </div>
          )}

          <div>
            <p className="ps-label uppercase tracking-wider mb-2">Outcome payoff matrix · {eventTitle}</p>
            <div className="ps-recess p-2 overflow-x-auto">
              <table className="w-full text-xs num">
                <thead className="text-[#8b95a5]">
                  <tr>
                    <th className="text-left p-2.5 font-semibold">Scenario</th>
                    <th className="text-right p-2.5 font-semibold">Perp</th>
                    <th className="text-right p-2.5 font-semibold">pm-AMM</th>
                    <th className="text-right p-2.5 font-semibold">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {sim.scenarios.map((s) => (
                    <tr key={s.label} className="border-t border-white/5">
                      <td className="p-2.5 text-[#e2e8f0] font-medium">{s.label}</td>
                      <td className={`p-2.5 text-right font-semibold ${s.perpPnl >= 0 ? 'text-[#34d399]' : 'text-[#fb7185]'}`}>{fmt(s.perpPnl)}</td>
                      <td className={`p-2.5 text-right font-semibold ${s.pmPnl >= 0 ? 'text-[#34d399]' : 'text-[#fb7185]'}`}>{fmt(s.pmPnl)}</td>
                      <td className={`p-2.5 text-right font-bold ${s.netPnl >= 0 ? 'text-[#34d399]' : 'text-[#fb7185]'}`}>{fmt(s.netPnl)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-[#8b95a5] mt-2">
              Estimates assume the event resolves in the direction of the underlying move and no pm-AMM slippage.
            </p>
          </div>
        </div>

        {error && <div className="mt-4 rounded-[18px] bg-rose-400/10 p-3.5 text-[13px] font-medium text-[#fecdd3]">{error}</div>}

        <div className="flex gap-3 pt-5">
          <button onClick={onClose} className="ps-pill ps-pill-frost flex-1 h-12 text-sm">
            Edit size
          </button>
          <button
            onClick={onConfirm}
            disabled={submitting || !executable}
            className="ps-pill ps-btn-mint flex-1 h-12 text-sm"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitting ? 'Signing on Solana…' : 'Confirm & sign'}
          </button>
        </div>
      </div>
    </div>
  );
};
