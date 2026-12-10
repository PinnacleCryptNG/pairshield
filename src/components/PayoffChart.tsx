import { useMemo, useState } from 'react';
import type { FC, MouseEvent as ReactMouseEvent, TouchEvent as ReactTouchEvent } from 'react';
import type { CurvePoint } from '../lib/riskEngine';
import { formatPct, formatSignedUsd } from '../lib/format';

interface Props {
  curve: CurvePoint[];
}

const W = 640;
const H = 200;
const PAD = { top: 16, right: 16, bottom: 32, left: 78 };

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
    const ticks = [0, 1, 2, 3, 4].map((k) => yMin + ((yMax - yMin) * k) / 4);
    return { x, y, line, ticks, innerW, innerH };
  }, [curve]);

  const onMove = (evt: ReactMouseEvent<SVGRectElement>) => {
    const rect = evt.currentTarget.getBoundingClientRect();
    const px = ((evt.clientX - rect.left) / rect.width) * W;
    const ratio = (px - PAD.left) / geo.innerW;
    setHover(Math.min(curve.length - 1, Math.max(0, Math.round(ratio * (curve.length - 1)))));
  };

  const active = hover !== null ? curve[hover] : null;

  return (
    <div>
      <div className="legend">
        <span>
          <i className="swatch-loss" /> Unhedged perp (full capital)
        </span>
        <span>
          <i className="swatch-gain" /> PairShield hybrid
        </span>
        <span className="num">Underlying move −20% to +20%</span>
      </div>

      <div className="chart-frame">
        <svg viewBox={`0 0 ${W} ${H}`} className="num w-full h-auto" role="img" aria-label="Payoff curve">
          {geo.ticks.map((t, i) => (
            <g key={i}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={geo.y(t)}
                y2={geo.y(t)}
                stroke="var(--rule)"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={geo.y(t) + 4}
                textAnchor="end"
                fontSize={11}
                fill="var(--ink-faint)"
                fontFamily="Atkinson Hyperlegible, sans-serif"
              >
                {formatSignedUsd(t, 0)}
              </text>
            </g>
          ))}

          {[-20, -15, -10, -5, 0, 5, 10, 15, 20].map((m) => {
            const xPos = geo.x(m + 20);
            return (
              <g key={m}>
                <line
                  x1={xPos}
                  x2={xPos}
                  y1={PAD.top}
                  y2={H - PAD.bottom}
                  stroke={m === 0 ? 'var(--rule-strong)' : 'var(--rule)'}
                  strokeWidth={1}
                />
                {m % 10 === 0 && (
                  <text
                    x={xPos}
                    y={H - 10}
                    textAnchor="middle"
                    fontSize={11}
                    fill="var(--ink-faint)"
                    fontFamily="Atkinson Hyperlegible, sans-serif"
                  >
                    {formatPct(m, 0)}
                  </text>
                )}
              </g>
            );
          })}

          <path d={geo.line('unhedged')} fill="none" stroke="var(--loss)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <path d={geo.line('hybrid')} fill="none" stroke="var(--gain)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />

          {active && hover !== null && (
            <g>
              <line x1={geo.x(hover)} x2={geo.x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--rule-strong)" strokeWidth={1} />
              <circle cx={geo.x(hover)} cy={geo.y(active.unhedged)} r={4} fill="var(--loss)" />
              <circle cx={geo.x(hover)} cy={geo.y(active.hybrid)} r={4} fill="var(--gain)" />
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

        {active && (
          <div className="chart-tip num">
            <div>Underlying {formatPct(active.move, 0)}</div>
            <div className="loss">Unhedged {formatSignedUsd(active.unhedged)}</div>
            <div className="gain">Hybrid {formatSignedUsd(active.hybrid)}</div>
          </div>
        )}
      </div>
    </div>
  );
};
