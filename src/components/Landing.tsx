import { motion, useReducedMotion } from 'motion/react';
import { Button } from './Button';
import { preloadAomiChat } from '../lib/aomi';
import { LogoMark } from './LogoMark';
import { TractionEdgeBar } from './TractionEdgeBar';
import { HeroSimulator } from './HeroSimulator';

const EASE = [0.22, 1, 0.36, 1] as const;
const HEADLINE = 'See the hedge before you sign.';

const STEPS = [
  {
    leg: 'iris',
    title: 'Take a side on the event',
    body: 'Pick a live PREDICT pm-AMM market and mint a YES + NO set with USDG collateral.',
  },
  {
    leg: 'ember',
    title: 'Pair it with a Phoenix perp',
    body: 'Choose the perp, direction and leverage. Split your capital between the two legs.',
  },
  {
    leg: 'both',
    title: 'Read the payoff, then sign once',
    body: 'The risk guard shows liquidation and every outcome first. One Solana transaction carries both legs.',
  },
] as const;

export function Landing({ onEnter, onAskAomi }: { onEnter: () => void; onAskAomi: () => void }) {
  const reduce = useReducedMotion();
  const rise = (delay: number) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.6, delay, ease: EASE },
        };

  return (
    <div className="lp">
      <header className="lp-top">
        <div className="brand">
          <LogoMark className="brand-mark" animated />
          <div className="brand-name">PairShield</div>
        </div>
        <nav className="lp-nav" aria-label="Page">
          <a className="nav-link" href="#sim">
            Risk engine
          </a>
          <a className="nav-link" href="#how">
            How it works
          </a>
          <a className="nav-link" href="https://github.com/PinnacleCryptNG/pairshield" target="_blank" rel="noreferrer">
            Docs
          </a>
          <Button tone="accent" onClick={onEnter}>
            Enter app
          </Button>
        </nav>
      </header>

      <main className="hero">
        <div className="hero-copy">
          <motion.p className="legs-line" {...rise(0)}>
            <i className="i-iris" />
            PREDICT pm-AMM
            <span aria-hidden="true">×</span>
            <i className="i-ember" />
            Phoenix Flight
          </motion.p>

          <h1 className="display" aria-label={HEADLINE}>
            {HEADLINE.split(' ').map((w, i) => (
              <motion.span
                key={i}
                className="word"
                aria-hidden="true"
                initial={reduce ? false : { opacity: 0, y: '0.45em', filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.7, delay: 0.08 + i * 0.07, ease: EASE }}
              >
                {w}
                {i < HEADLINE.split(' ').length - 1 ? ' ' : ''}
              </motion.span>
            ))}
          </h1>

          <motion.p className="hero-body measure" {...rise(0.45)}>
            Paired protection for event markets. Mint binary outcomes on pm-AMM and pair your thesis with a
            Phoenix perp in a single Solana transaction, after a net PnL simulation you can read.
          </motion.p>

          <motion.div className="hero-ctas" {...rise(0.55)}>
            <Button tone="accent" className="btn-lg" onClick={onEnter}>
              Try PairShield on devnet
            </Button>
            <Button tone="ghost" className="btn-lg" onClick={onAskAomi} onMouseEnter={preloadAomiChat} onFocus={preloadAomiChat}>
              Ask Aomi
            </Button>
            <a className="btn btn-lg" href="#how">
              How it works
            </a>
          </motion.div>

          <motion.div className="hero-tele" {...rise(0.7)}>
            <TractionEdgeBar />
          </motion.div>
        </div>

        <HeroSimulator />
      </main>

      <section id="how" className="how" aria-labelledby="how-title">
        <div className="how-head">
          <h2 id="how-title">One view. Two instruments. Zero blind signing.</h2>
          <p className="fine measure" style={{ maxWidth: '38ch' }}>
            The pm-AMM leg executes on-chain. The Phoenix leg is committed in the same transaction as a paired intent.
          </p>
        </div>
        <ol className="how-steps">
          {STEPS.map((s) => (
            <li key={s.title} className="how-step" data-leg={s.leg}>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="proof">
        <ul>
          <li>
            <strong className="num">310+</strong>
            <span>Active devnet markets</span>
          </li>
          <li>
            <strong>Atomic 1-tx</strong>
            <span>pm-AMM mint and perp intent</span>
          </li>
          <li>
            <strong>Pre-sign</strong>
            <span>Net PnL risk simulator</span>
          </li>
          <li>
            <strong className="num">$0</strong>
            <span>Devnet cost to test</span>
          </li>
        </ul>
      </footer>
    </div>
  );
}
