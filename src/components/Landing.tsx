import { motion, useReducedMotion } from 'motion/react';
import { Button } from './Button';
import { LogoMark } from './LogoMark';
import { TractionEdgeBar } from './TractionEdgeBar';

const BARS = Array.from({ length: 32 }, (_, i) => {
  const h = Math.sin(i * 0.18) * 28 + 48 + (i > 16 ? (i - 16) * 1.6 : 0);
  return Math.max(12, Math.min(100, h));
});

const spring = { type: 'spring' as const, stiffness: 520, damping: 34, mass: 0.65 };

export function Landing({ onEnter }: { onEnter: () => void }) {
  const reduce = useReducedMotion();

  return (
    <div className="landing">
      <header className="topbar">
        <div className="brand">
          <LogoMark className="brand-mark" />
          <div className="brand-text">
            <div className="brand-name">
              PairShield
              <span className="badge">Devnet</span>
            </div>
            <div className="brand-sub" title="PREDICT pm-AMM × Phoenix Flight">
              PREDICT pm-AMM × Phoenix Flight
            </div>
          </div>
        </div>
        <nav className="top-nav" aria-label="Page">
          <motion.button type="button" className="nav-link" whileHover={reduce ? undefined : { color: '#14202c' }} whileTap={reduce ? undefined : { scale: 0.98 }} transition={spring}>
            Risk Engine
          </motion.button>
          <motion.button type="button" className="nav-link" whileHover={reduce ? undefined : { color: '#14202c' }} whileTap={reduce ? undefined : { scale: 0.98 }} transition={spring}>
            Markets
          </motion.button>
          <motion.button type="button" className="nav-link" whileHover={reduce ? undefined : { color: '#14202c' }} whileTap={reduce ? undefined : { scale: 0.98 }} transition={spring}>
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
          <p className="hero-lead measure">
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
              Adverse move hedge buffer <strong className="num gain">+$420.00</strong>
            </span>
          </figcaption>
          <motion.div
            className="risk-bars"
            aria-hidden="true"
            initial={reduce ? false : { scaleY: 0.12 }}
            animate={{ scaleY: 1 }}
            transition={reduce ? { duration: 0 } : { duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          >
            {BARS.map((h, i) => (
              <span key={i} className="risk-bar" style={{ height: `${h}%` }} />
            ))}
          </motion.div>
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
