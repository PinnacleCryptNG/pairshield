import { motion, useReducedMotion } from 'motion/react';
import type { SVGProps } from 'react';

type Props = Omit<SVGProps<SVGSVGElement>, 'ref'> & { animated?: boolean };

/**
 * The brace: two legs (iris = pm-AMM, ember = Phoenix perp) meeting in one stem,
 * the single transaction that carries both.
 */
export function LogoMark({ animated = false, ...props }: Props) {
  const reduce = useReducedMotion();
  const draw = animated && !reduce;
  const leg = (d: string, color: string, delay: number) => (
    <motion.path
      d={d}
      fill="none"
      stroke={color}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={draw ? { pathLength: 0 } : false}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.7, delay, ease: [0.65, 0, 0.35, 1] }}
    />
  );
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
      {leg('M7 5.5C7 14 16 13.5 16 21', 'var(--iris)', 0)}
      {leg('M25 5.5C25 14 16 13.5 16 21', 'var(--ember)', 0.08)}
      {leg('M16 21V27', 'var(--ink)', 0.55)}
    </svg>
  );
}
