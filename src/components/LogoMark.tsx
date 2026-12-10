import type { SVGProps } from 'react';

/** Three bars, one stroke. The mark is the risk curve, not a shield emoji. */
export function LogoMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...props}>
      <path
        d="M8 24V15.5M16 24V8.5M24 24V13"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
