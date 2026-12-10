import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { animate, motion, useReducedMotion } from 'motion/react';
import { simulateHybridStrategy } from '../lib/riskEngine';
import { formatPct, formatSignedUsd } from '../lib/format';
import { AnimatedNumber } from './AnimatedNumber';

const W = 600;
const H = 290;
const PAD = { top: 18, right: 10, bottom: 30, left: 10 };
const EASE = [0.22, 1, 0.36, 1] as const;
const LEVERAGES = [2, 5, 10] as const;

/**
 * The landing hero runs the real pre-sign engine: a long NVDA perp, insured with NO on
 * "NVIDIA beats Q4", against the same perp held bare. Drag across to move the underlying.
 */
export function HeroSimulator() {
  const reduce = useReducedMotion();
  const [lev, setLev] = useState<(typeof LEVERAGES)[number]>(5);
  const [idx, setIdx] = useState(20);
  const [touched, setTouched] = useState(false);
  const dragging = useRef(false);
  const sweep = useRef<ReturnType<typeof animate> | null>(null);
  const uid = 'hs';

  const sim = useMemo(
    () =>
      simulateHybridStrategy({
        totalUsdc: 1000,
        hedgeRatioPct: 40,
        eventProbYes: 0.68,
        userStance: 'NO',
        perpDirection: 'LONG',
        entryPrice: 142.5,
        leverage: lev,
      }),
    [lev]
  );
  const curve = sim.curve;

  const geo = useMemo(() => {
    const vals = curve.flatMap((p) => [p.unhedged, p.hybrid]);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const span = hi - lo || 1;
    const yMin = lo - span * 0.08;
    const yMax = hi + span * 0.08;
    const iw = W - PAD.left - PAD.right;
    const ih = H - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (i / (curve.length - 1)) * iw;
    const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * ih;
    const pts = (k: 'hybrid' | 'unhedged') => curve.map((p, i) => [x(i), y(p[k])] as const);
    const toD = (p: readonly (readonly [number, number])[]) =>
      p.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`).join(' ');
    const hy = pts('hybrid');
    const un = pts('unhedged');
    const between = `${toD(hy)} ${[...un].reverse().map(([a, b]) => `L${a.toFixed(1)} ${b.toFixed(1)}`).join(' ')} Z`;
    const top = PAD.top - 4;
    const bottom = H - PAD.bottom + 4;
    const above = `${toD(un)} L${x(curve.length - 1).toFixed(1)} ${top} L${x(0).toFixed(1)} ${top} Z`;
    const below = `${toD(un)} L${x(curve.length - 1).toFixed(1)} ${bottom} L${x(0).toFixed(1)} ${bottom} Z`;
    return { x, y, hybrid: toD(hy), unhedged: toD(un), between, above, below, zero: y(0), iw };
  }, [curve]);

  // The one orchestrated moment: after the curves draw, the market "drops" 12% on its own.
  useEffect(() => {
    if (reduce) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIdx(8);
      return;
    }
    const t = window.setTimeout(() => {
      sweep.current = animate(20, 8, {
        duration: 1.4,
        ease: [0.65, 0, 0.35, 1],
        onUpdate: (v) => setIdx(Math.round(v)),
      });
    }, 1250);
    return () => {
      window.clearTimeout(t);
      sweep.current?.stop();
    };
  }, [reduce]);

  const pick = (evt: ReactPointerEvent<HTMLDivElement>) => {
    const rect = evt.currentTarget.getBoundingClientRect();
    const px = ((evt.clientX - rect.left) / rect.width) * W;
    const r = (px - PAD.left) / geo.iw;
    setIdx(Math.min(curve.length - 1, Math.max(0, Math.round(r * (curve.length - 1)))));
  };
  const takeOver = () => {
    sweep.current?.stop();
    if (!touched) setTouched(true);
  };

  const p = curve[idx];
  const diff = p.hybrid - p.unhedged;
  const cx = geo.x(idx);
  const draw = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { pathLength: 0 },
          animate: { pathLength: 1 },
          transition: { pathLength: { duration: 0.9, delay, ease: EASE } },
        };
  const morph = { duration: reduce ? 0 : 0.55, ease: EASE };

  return (
    <motion.figure
      id="sim"
      className="sim"
      style={{ margin: 0 }}
      initial={reduce ? false : { opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.7, delay: 0.25, ease: EASE }}
    >
      <div className="sim-head">
        <div>
          <p className="sim-title">Long NVDA, insured with NO on a Q4 beat</p>
          <p className="sim-sub">$1,000 total. Drag across the chart to move NVDA.</p>
        </div>
        <div className="lev-chips" role="group" aria-label="Perp leverage">
          {LEVERAGES.map((l) => (
            <button key={l} type="button" aria-pressed={lev === l} onClick={() => setLev(l)}>
              {lev === l && (
                <motion.span layoutId="hero-lev" className="pill" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />
              )}
              <span className="t num">{l}x</span>
            </button>
          ))}
        </div>
      </div>

      <div
        className="sim-plot"
        onPointerDown={(e) => {
          dragging.current = true;
          takeOver();
          pick(e);
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'mouse' || dragging.current) {
            takeOver();
            pick(e);
          }
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onPointerLeave={() => (dragging.current = false)}
        role="img"
        aria-label={`At a ${formatPct(p.move, 0)} move, a bare long returns ${formatSignedUsd(p.unhedged, 0)} and the PairShield pair returns ${formatSignedUsd(p.hybrid, 0)}.`}
      >
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          <defs>
            <clipPath id={`${uid}-above`}>
              <motion.path initial={false} animate={{ d: geo.above }} transition={morph} />
            </clipPath>
            <clipPath id={`${uid}-below`}>
              <motion.path initial={false} animate={{ d: geo.below }} transition={morph} />
            </clipPath>
          </defs>

          {[-20, -10, 0, 10, 20].map((m) => (
            <g key={m}>
              <line x1={geo.x(m + 20)} x2={geo.x(m + 20)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--line)" />
              <text x={geo.x(m + 20)} y={H - 8} textAnchor="middle" className="sim-axis num">
                {m === 0 ? '0%' : formatPct(m, 0)}
              </text>
            </g>
          ))}
          <motion.line
            x1={PAD.left}
            x2={W - PAD.right}
            initial={false}
            animate={{ y1: geo.zero, y2: geo.zero }}
            transition={morph}
            stroke="var(--line-2)"
            strokeDasharray="3 5"
          />

          <motion.g
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: reduce ? 0 : 1.05 }}
          >
            <motion.path
              clipPath={`url(#${uid}-above)`}
              fill="var(--gain-dim)"
              initial={false}
              animate={{ d: geo.between }}
              transition={morph}
            />
            <motion.path
              clipPath={`url(#${uid}-below)`}
              fill="rgba(237,241,247,0.05)"
              initial={false}
              animate={{ d: geo.between }}
              transition={morph}
            />
          </motion.g>

          <motion.path
            d={geo.unhedged}
            fill="none"
            stroke="var(--loss)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            {...draw(0.45)}
            animate={{ d: geo.unhedged, pathLength: 1 }}
            transition={{ d: morph, pathLength: { duration: reduce ? 0 : 0.9, delay: reduce ? 0 : 0.45, ease: EASE } }}
          />
          <motion.path
            d={geo.hybrid}
            fill="none"
            stroke="var(--gain)"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            {...draw(0.6)}
            animate={{ d: geo.hybrid, pathLength: 1 }}
            transition={{ d: morph, pathLength: { duration: reduce ? 0 : 0.9, delay: reduce ? 0 : 0.6, ease: EASE } }}
          />

          <motion.g
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3, delay: reduce ? 0 : 1.15 }}
          >
            <line x1={cx} x2={cx} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--ink)" strokeOpacity={0.35} />
            <line
              x1={cx}
              x2={cx}
              y1={geo.y(p.unhedged)}
              y2={geo.y(p.hybrid)}
              stroke={diff >= 0 ? 'var(--gain)' : 'var(--loss)'}
              strokeWidth={4}
              strokeLinecap="round"
              opacity={0.55}
            />
            <circle cx={cx} cy={geo.y(p.unhedged)} r={5} fill="var(--bg)" stroke="var(--loss)" strokeWidth={2.5} />
            <circle cx={cx} cy={geo.y(p.hybrid)} r={6} fill="var(--gain)" stroke="var(--bg)" strokeWidth={2.5} />
          </motion.g>
        </svg>
        {!touched && !reduce && (
          <motion.span
            className="sim-hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 2.9, duration: 0.4 }}
          >
            Drag to move NVDA
          </motion.span>
        )}
      </div>

      <div className="sim-read">
        <div>
          <span className="k">NVDA moves</span>
          <span className="v num">
            <AnimatedNumber value={p.move} format={(n) => formatPct(Math.round(n), 0)} duration={0.2} />
          </span>
        </div>
        <div>
          <span className="k">Bare {lev}x long</span>
          <span className={`v num ${p.unhedged < 0 ? 'loss' : 'gain'}`}>
            <AnimatedNumber value={p.unhedged} format={(n) => formatSignedUsd(n, 0)} />
          </span>
        </div>
        <div>
          <span className="k">With PairShield</span>
          <span className={`v num ${p.hybrid < 0 ? 'loss' : 'gain'}`}>
            <AnimatedNumber value={p.hybrid} format={(n) => formatSignedUsd(n, 0)} />
          </span>
        </div>
      </div>
      <p className="fine sim-foot">
        Split 40% NO on pm-AMM at 32¢, 60% perp margin. Estimate from the same engine the app runs before you sign.
      </p>
    </motion.figure>
  );
}
