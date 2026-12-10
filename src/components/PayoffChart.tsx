import { useMemo, useState } from 'react';
import type { FC, PointerEvent as ReactPointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { CurvePoint } from '../lib/riskEngine';
import { formatPct, formatSignedUsd } from '../lib/format';

interface Props {
  curve: CurvePoint[];
}

const W = 640;
const H = 240;
const PAD = { top: 14, right: 12, bottom: 30, left: 80 };
const EASE = [0.22, 1, 0.36, 1] as const;

/** Net PnL across the move. Lines morph as the ticket changes; the shaded band is what the pair saves. */
export const PayoffChart: FC<Props> = ({ curve }) => {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<number | null>(null);
  const [touch, setTouch] = useState(false);

  const geo = useMemo(() => {
    const values = curve.flatMap((p) => [p.unhedged, p.hybrid]);
    const rawMin = Math.min(0, ...values);
    const rawMax = Math.max(0, ...values);
    const span = rawMax - rawMin || 1;
    const yMin = rawMin - span * 0.08;
    const yMax = rawMax + span * 0.08;
    const iw = W - PAD.left - PAD.right;
    const ih = H - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (i / (curve.length - 1)) * iw;
    const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * ih;
    const pts = (k: 'unhedged' | 'hybrid') => curve.map((p, i) => [x(i), y(p[k])] as const);
    const d = (p: readonly (readonly [number, number])[]) =>
      p.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ');
    const un = pts('unhedged');
    const hy = pts('hybrid');
    const between = `${d(hy)} ${[...un].reverse().map(([a, b]) => `L${a.toFixed(1)} ${b.toFixed(1)}`).join(' ')} Z`;
    const last = x(curve.length - 1).toFixed(1);
    const first = x(0).toFixed(1);
    const above = `${d(un)} L${last} ${PAD.top - 2} L${first} ${PAD.top - 2} Z`;
    const ticks = [0, 1, 2, 3, 4].map((k) => yMin + ((yMax - yMin) * k) / 4);
    return { x, y, iw, ih, unhedged: d(un), hybrid: d(hy), between, above, ticks };
  }, [curve]);

  const pick = (evt: ReactPointerEvent<SVGRectElement>) => {
    const svg = evt.currentTarget.ownerSVGElement;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((evt.clientX - rect.left) / rect.width) * W;
    const r = (px - PAD.left) / geo.iw;
    setHover(Math.min(curve.length - 1, Math.max(0, Math.round(r * (curve.length - 1)))));
  };

  const morph = { duration: reduce ? 0 : 0.5, ease: EASE };
  const active = hover !== null ? curve[hover] : null;
  const tipLeftPct = hover !== null ? (geo.x(hover) / W) * 100 : 0;

  return (
    <div>
      <div className="legend">
        <span>
          <i className="swatch-loss" /> Bare perp, full capital
        </span>
        <span>
          <i className="swatch-gain" /> PairShield pair
        </span>
        <span>
          <i className="swatch-shield" /> Shielded
        </span>
      </div>

      <div className="chart-frame">
        <svg viewBox={`0 0 ${W} ${H}`} className="num" role="img" aria-label="Net PnL against the underlying move, from −20% to +20%">
          <defs>
            <clipPath id="pc-above">
              <motion.path initial={false} animate={{ d: geo.above }} transition={morph} />
            </clipPath>
          </defs>

          {geo.ticks.map((t, i) => (
            <g key={i}>
              <line x1={PAD.left} x2={W - PAD.right} y1={geo.y(t)} y2={geo.y(t)} stroke="var(--line)" />
              <text x={PAD.left - 10} y={geo.y(t) + 4} textAnchor="end" className="pc-axis">
                {formatSignedUsd(t, 0)}
              </text>
            </g>
          ))}
          {[-20, -10, 0, 10, 20].map((m) => (
            <g key={m}>
              <line
                x1={geo.x(m + 20)}
                x2={geo.x(m + 20)}
                y1={PAD.top}
                y2={H - PAD.bottom}
                stroke={m === 0 ? 'var(--line-2)' : 'var(--line)'}
              />
              <text x={geo.x(m + 20)} y={H - 10} textAnchor="middle" className="pc-axis">
                {m === 0 ? '0%' : formatPct(m, 0)}
              </text>
            </g>
          ))}
          <motion.line
            x1={PAD.left}
            x2={W - PAD.right}
            initial={false}
            animate={{ y1: geo.y(0), y2: geo.y(0) }}
            transition={morph}
            stroke="var(--ink-3)"
            strokeDasharray="3 5"
          />

          <motion.path clipPath="url(#pc-above)" fill="var(--gain-dim)" initial={false} animate={{ d: geo.between }} transition={morph} />

          <motion.path
            fill="none"
            stroke="var(--loss)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            initial={reduce ? false : { d: geo.unhedged, pathLength: 0 }}
            animate={{ d: geo.unhedged, pathLength: 1 }}
            transition={{ d: morph, pathLength: { duration: reduce ? 0 : 0.8, ease: EASE } }}
          />
          <motion.path
            fill="none"
            stroke="var(--gain)"
            strokeWidth={2.75}
            strokeLinejoin="round"
            strokeLinecap="round"
            initial={reduce ? false : { d: geo.hybrid, pathLength: 0 }}
            animate={{ d: geo.hybrid, pathLength: 1 }}
            transition={{ d: morph, pathLength: { duration: reduce ? 0 : 0.8, delay: reduce ? 0 : 0.1, ease: EASE } }}
          />

          {active && hover !== null && (
            <g pointerEvents="none">
              <line x1={geo.x(hover)} x2={geo.x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--ink)" strokeOpacity={0.35} />
              <circle cx={geo.x(hover)} cy={geo.y(active.unhedged)} r={4.5} fill="var(--bg-2)" stroke="var(--loss)" strokeWidth={2} />
              <circle cx={geo.x(hover)} cy={geo.y(active.hybrid)} r={5} fill="var(--gain)" stroke="var(--bg-2)" strokeWidth={2} />
            </g>
          )}

          <rect
            x={PAD.left}
            y={PAD.top}
            width={geo.iw}
            height={geo.ih}
            fill="transparent"
            style={{ cursor: 'crosshair' }}
            onPointerDown={(e) => {
              setTouch(e.pointerType !== 'mouse');
              pick(e);
            }}
            onPointerMove={pick}
            onPointerLeave={() => {
              if (!touch) setHover(null);
            }}
          />
        </svg>

        {active && (
          <div
            className="chart-tip num"
            style={
              tipLeftPct > 55
                ? { right: `${100 - tipLeftPct + 2}%` }
                : { left: `${tipLeftPct + 2}%` }
            }
          >
            <div className="h">Underlying {formatPct(active.move, 0)}</div>
            <div>
              Bare <span className={active.unhedged < 0 ? 'loss' : 'gain'}>{formatSignedUsd(active.unhedged)}</span>
            </div>
            <div>
              Pair <span className={active.hybrid < 0 ? 'loss' : 'gain'}>{formatSignedUsd(active.hybrid)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
