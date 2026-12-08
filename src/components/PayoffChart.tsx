import { useMemo, useState } from 'react';
import type { FC, MouseEvent as ReactMouseEvent, TouchEvent as ReactTouchEvent } from 'react';
import type { CurvePoint } from '../lib/riskEngine';

interface Props {
  curve: CurvePoint[];
}

const W = 640;
const H = 280;
const PAD = { top: 16, right: 18, bottom: 34, left: 64 };
const ROSE = '#fb7185';
const MINT = '#34d399';

const money = (n: number) => `${n >= 0 ? '+' : '−'}$${Math.abs(n).toFixed(0)}`;

export const PayoffChart: FC<Props> = ({ curve }) => {
  const [hover, setHover] = useState<number | null>(null);

  const geo = useMemo(() => {
    const values = curve.flatMap((p) => [p.unhedged, p.hybrid]);
    const rawMin = Math.min(0, ...values);
    const rawMax = Math.max(0, ...values);
    const span = rawMax - rawMin || 1;
    const yMin = rawMin - span * 0.1;
    const yMax = rawMax + span * 0.1;
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (i / (curve.length - 1)) * innerW;
    const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * innerH;
    const line = (key: 'unhedged' | 'hybrid') =>
      curve.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(' ');
    const area = `${line('hybrid')} L${x(curve.length - 1).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`;
    const ticks = [0, 1, 2, 3, 4].map((k) => yMin + ((yMax - yMin) * k) / 4);
    return { x, y, line, area, ticks, zeroY: y(0), innerW, innerH };
  }, [curve]);

  const onMove = (evt: ReactMouseEvent<SVGRectElement>) => {
    const rect = evt.currentTarget.getBoundingClientRect();
    const px = ((evt.clientX - rect.left) / rect.width) * W;
    const ratio = (px - PAD.left) / geo.innerW;
    setHover(Math.min(curve.length - 1, Math.max(0, Math.round(ratio * (curve.length - 1)))));
  };

  const active = hover !== null ? curve[hover] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
        <span className="inline-flex items-center gap-2 rounded-full bg-[#fb7185]/14 text-[#fb7185] px-3 py-1">
          <span className="w-3 h-[3px] rounded-full bg-[#fb7185]" /> Unhedged perp (full capital)
        </span>
        <span className="inline-flex items-center gap-2 rounded-full bg-[#34d399]/14 text-[#34d399] px-3 py-1">
          <span className="w-3 h-[3px] rounded-full bg-[#34d399]" /> PairShield hybrid
        </span>
        <span className="ml-auto text-[#8b95a5] font-medium">Underlying move −20% → +20%</span>
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none" role="img" aria-label="Payoff curve">
          <defs>
            <linearGradient id="hybridFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={MINT} stopOpacity="0.22" />
              <stop offset="100%" stopColor={MINT} stopOpacity="0" />
            </linearGradient>
          </defs>

          {geo.ticks.map((t, i) => (
            <g key={i}>
              <line x1={PAD.left} x2={W - PAD.right} y1={geo.y(t)} y2={geo.y(t)} stroke="#1e232c" strokeWidth={1} />
              <text x={PAD.left - 10} y={geo.y(t) + 4} textAnchor="end" fontSize={11} fill="#8b95a5" fontFamily="inherit">
                {money(t)}
              </text>
            </g>
          ))}

          {[-20, -15, -10, -5, 0, 5, 10, 15, 20].map((m) => {
            const xPos = geo.x(m + 20);
            return (
              <g key={m}>
                <line x1={xPos} x2={xPos} y1={PAD.top} y2={H - PAD.bottom} stroke={m === 0 ? '#3a4150' : '#171b22'} strokeWidth={1} strokeDasharray={m === 0 ? '4 4' : undefined} />
                {m % 10 === 0 && (
                  <text x={xPos} y={H - 12} textAnchor="middle" fontSize={11} fill="#8b95a5">
                    {m > 0 ? `+${m}%` : `${m}%`}
                  </text>
                )}
              </g>
            );
          })}

          <path d={geo.area} fill="url(#hybridFill)" />
          <path d={geo.line('unhedged')} fill="none" stroke={ROSE} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
          <path d={geo.line('hybrid')} fill="none" stroke={MINT} strokeWidth={2.75} strokeLinejoin="round" strokeLinecap="round" />

          {active && hover !== null && (
            <g>
              <line x1={geo.x(hover)} x2={geo.x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="#4b5563" strokeWidth={1} />
              <circle cx={geo.x(hover)} cy={geo.y(active.unhedged)} r={5} fill={ROSE} stroke="#0f1217" strokeWidth={2} />
              <circle cx={geo.x(hover)} cy={geo.y(active.hybrid)} r={5} fill={MINT} stroke="#0f1217" strokeWidth={2} />
            </g>
          )}

          <rect
            x={PAD.left}
            y={PAD.top}
            width={geo.innerW}
            height={geo.innerH}
            fill="transparent"
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
            onTouchMove={(e: ReactTouchEvent<SVGRectElement>) => {
              const t = e.touches[0];
              const rect = e.currentTarget.getBoundingClientRect();
              const px = ((t.clientX - rect.left) / rect.width) * W;
              const ratio = (px - PAD.left) / geo.innerW;
              setHover(Math.min(curve.length - 1, Math.max(0, Math.round(ratio * (curve.length - 1)))));
            }}
          />
        </svg>

        {active && hover !== null && (
          <div className="absolute top-2 right-2 rounded-[16px] bg-[#1a1e26]/95 backdrop-blur px-3.5 py-2.5 text-[12px] font-semibold num shadow-[0_10px_24px_rgba(0,0,0,0.45)] pointer-events-none space-y-1">
            <div className="text-[#8b95a5]">Underlying {active.move >= 0 ? '+' : ''}{active.move}%</div>
            <div className="text-[#fb7185]">Unhedged {money(active.unhedged)}</div>
            <div className="text-[#34d399]">Hybrid {money(active.hybrid)}</div>
          </div>
        )}
      </div>
    </div>
  );
};
