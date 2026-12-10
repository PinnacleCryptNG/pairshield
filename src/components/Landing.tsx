import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Button } from './Button';
import { LogoMark } from './LogoMark';
import { TractionEdgeBar } from './TractionEdgeBar';
import { formatPct, formatUsd } from '../lib/format';

const N = 24;
const EASE = [0.22, 1, 0.36, 1] as const;

const POINTS = Array.from({ length: N }, (_, i) => {
  const t = i / (N - 1);
  const move = -20 + t * 40;
  const hybrid = 34 + Math.pow(t, 1.35) * 62;
  const bare = 16 + t * 76;
  const buffer = 420 * (1 - t * 0.72);
  return { move, hybrid, bare, buffer };
});

function linePath(key: 'hybrid' | 'bare') {
  return POINTS.map((p, i) => {
    const x = (i / (N - 1)) * 240;
    const y = 100 - p[key];
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(' ');
}

const HYBRID = linePath('hybrid');
const BARE = linePath('bare');

const spring = { type: 'spring' as const, stiffness: 520, damping: 34, mass: 0.65 };

export function Landing({ onEnter }: { onEnter: () => void }) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const point = active === null ? POINTS[0] : POINTS[active];
  const ink = '#f6f1e7';

  return (
    <div className="landing">
      <header className="topbar">
        <div className="brand">
          <LogoMark className="brand-mark" />
          <div className="brand-name">PairShield</div>
        </div>
        <nav className="top-nav" aria-label="Page">
          <motion.button type="button" className="nav-link" whileHover={reduce ? undefined : { color: ink }} whileTap={reduce ? undefined : { scale: 0.98 }} transition={spring}>
            Risk Engine
          </motion.button>
          <motion.button type="button" className="nav-link" whileHover={reduce ? undefined : { color: ink }} whileTap={reduce ? undefined : { scale: 0.98 }} transition={spring}>
            Markets
          </motion.button>
          <motion.button type="button" className="nav-link" whileHover={reduce ? undefined : { color: ink }} whileTap={reduce ? undefined : { scale: 0.98 }} transition={spring}>
            Docs
          </motion.button>
          <Button tone="accent" onClick={onEnter}>
            Enter App
          </Button>
        </nav>
      </header>

      <TractionEdgeBar />

      <main className="hero">
        <div className="hero-copy">
          <h1 className="display">Paired protection for event markets</h1>
          <p className="hero-lead measure">PREDICT pm-AMM × Phoenix Flight</p>
          <p className="hero-body measure">
            Hedge prediction markets with Phoenix perpetuals in one unified interface.
          </p>
          <p className="hero-body measure">
            One view. Two instruments. Zero blind signing. Mint binary outcomes on pm-AMM and atomically pair your thesis with Phoenix perps in a single Solana transaction.
          </p>
          <Button tone="accent" onClick={onEnter}>
            Try PairShield now
          </Button>
          <ul className="hero-meta">
            <li>Get Started</li>
            <li>Live on Devnet</li>
            <li>USDG Collateral</li>
          </ul>
        </div>

        <figure className="risk-figure">
          <figcaption className="risk-cap">
            <span>Live risk curve simulation</span>
            <span>
              {active === null ? 'Adverse move hedge buffer' : `Hedge buffer at ${formatPct(point.move, 0)}`}{' '}
              <strong className="num gain">+{formatUsd(point.buffer)}</strong>
            </span>
          </figcaption>
          <div className="plot" onMouseLeave={() => setActive(null)}>
            <svg className="plot-svg" viewBox="0 0 240 100" preserveAspectRatio="none" aria-hidden="true">
              <motion.path
                d={BARE}
                fill="none"
                stroke="var(--loss)"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                pathLength={1}
                strokeDasharray={1}
                initial={{ strokeDashoffset: reduce ? 0 : 1 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: reduce ? 0 : 0.36, ease: EASE, delay: reduce ? 0 : 0.05 }}
              />
              <motion.path
                d={HYBRID}
                fill="none"
                stroke="var(--gain)"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                pathLength={1}
                strokeDasharray={1}
                initial={{ strokeDashoffset: reduce ? 0 : 1 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: reduce ? 0 : 0.38, ease: EASE }}
              />
            </svg>
            <div className="plot-bars" aria-hidden="true">
              {POINTS.map((p, i) => (
                <motion.span
                  key={i}
                  className={active === i ? 'plot-bar is-hot' : 'plot-bar'}
                  style={{ height: `${p.hybrid}%` }}
                  initial={reduce ? false : { scaleY: 0.18 }}
                  animate={{ scaleY: 1 }}
                  transition={{
                    duration: reduce ? 0 : 0.32,
                    delay: reduce ? 0 : i * 0.012,
                    ease: EASE,
                  }}
                  onMouseEnter={() => setActive(i)}
                />
              ))}
            </div>
          </div>
        </figure>
      </main>

      <footer className="proof">
        <ul>
          <li>
            <strong className="num">310+</strong>
            <span>Active Devnet Markets</span>
          </li>
          <li>
            <strong>Atomic 1-Tx</strong>
            <span>pm-AMM Mint + Perp Intent</span>
          </li>
          <li>
            <strong>Pre-Sign</strong>
            <span>Net PnL Risk Simulator</span>
          </li>
          <li>
            <strong className="num">$0</strong>
            <span>Devnet Cost to Test</span>
          </li>
        </ul>
      </footer>
    </div>
  );
}
