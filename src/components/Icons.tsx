import type { ReactNode, SVGProps } from 'react';

/**
 * PairShield icon set. One 24px grid, one 1.75 stroke, rounded joins. Shapes that carry
 * meaning get a soft duotone fill (currentColor at low opacity) so they read at small sizes.
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

function Svg({ size = 20, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

const tone = { fill: 'currentColor', fillOpacity: 0.18, stroke: 'none' } as const;

export const IconBack = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 6 4 12l6 6" />
    <path d="M4.5 12H15a5 5 0 0 1 5 5v1" />
  </Svg>
);

export const IconFaucet = (p: IconProps) => (
  <Svg {...p}>
    <path {...tone} d="M12 21a6 6 0 0 0 6-6c0-3.4-3.3-7.3-5.2-9.3a1.1 1.1 0 0 0-1.6 0C9.3 7.7 6 11.6 6 15a6 6 0 0 0 6 6Z" />
    <path d="M12 21a6 6 0 0 0 6-6c0-3.4-3.3-7.3-5.2-9.3a1.1 1.1 0 0 0-1.6 0C9.3 7.7 6 11.6 6 15a6 6 0 0 0 6 6Z" />
    <path d="M12 12.5v5M9.5 15h5" />
  </Svg>
);

export const IconPositions = (p: IconProps) => (
  <Svg {...p}>
    <path {...tone} d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" />
    <path d="m12 3 8.5 4.5L12 12 3.5 7.5 12 3Z" />
    <path d="m3.5 12 8.5 4.5 8.5-4.5" />
    <path d="m3.5 16.5 8.5 4.5 8.5-4.5" />
  </Svg>
);

export const IconRefresh = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20 11.5A8 8 0 0 0 6 6.3L4 8.5" />
    <path d="M4 4v4.5h4.5" />
    <path d="M4 12.5a8 8 0 0 0 14 5.2l2-2.2" />
    <path d="M20 20v-4.5h-4.5" />
  </Svg>
);

export const IconShieldSign = (p: IconProps) => (
  <Svg {...p}>
    <path {...tone} d="M12 3 5 5.8v5.4c0 4.4 3 8.2 7 9.8 4-1.6 7-5.4 7-9.8V5.8L12 3Z" />
    <path d="M12 3 5 5.8v5.4c0 4.4 3 8.2 7 9.8 4-1.6 7-5.4 7-9.8V5.8L12 3Z" />
    <path d="m8.8 12.2 2.2 2.2 4.4-4.6" />
  </Svg>
);

export const IconExternal = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 4h6v6" />
    <path d="M20 4 11 13" />
    <path d="M18 14v4.5A1.5 1.5 0 0 1 16.5 20h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
  </Svg>
);

export const IconClose = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

export const IconAlert = (p: IconProps) => (
  <Svg {...p}>
    <path {...tone} d="M10.3 4.2 2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" />
    <path d="M10.3 4.2 2.9 17.5A2 2 0 0 0 4.6 20.5h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" />
    <path d="M12 9.5v4M12 17h.01" />
  </Svg>
);

/** pm-AMM leg: a YES coin and a NO coin minted as one set. */
export const IconOutcome = (p: IconProps) => (
  <Svg {...p}>
    <circle {...tone} cx="9" cy="12" r="6" />
    <circle cx="9" cy="12" r="6" />
    <path d="M14.5 6.3a6 6 0 1 1 0 11.4" />
    <path d="m6.8 12 1.6 1.6 2.9-3.1" />
  </Svg>
);

/** Phoenix perp leg: candles on a rising wick. */
export const IconPerp = (p: IconProps) => (
  <Svg {...p}>
    <rect {...tone} x="4" y="9" width="4" height="7" rx="1" />
    <rect {...tone} x="10" y="5" width="4" height="9" rx="1" />
    <rect {...tone} x="16" y="7" width="4" height="6" rx="1" />
    <path d="M6 6v3M6 16v3M12 3v2M12 14v4M18 4v3M18 13v4" />
    <rect x="4" y="9" width="4" height="7" rx="1" />
    <rect x="10" y="5" width="4" height="9" rx="1" />
    <rect x="16" y="7" width="4" height="6" rx="1" />
  </Svg>
);

export const IconTarget = (p: IconProps) => (
  <Svg {...p}>
    <circle {...tone} cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="1" fill="currentColor" />
  </Svg>
);

export const IconPayout = (p: IconProps) => (
  <Svg {...p}>
    <ellipse {...tone} cx="12" cy="7" rx="7" ry="3" />
    <ellipse cx="12" cy="7" rx="7" ry="3" />
    <path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7" />
    <path d="M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" />
  </Svg>
);

export const IconScale = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v16M7 20h10M5 7h14" />
    <path {...tone} d="M2.5 14 5 8l2.5 6a2.5 2.5 0 0 1-5 0ZM16.5 14 19 8l2.5 6a2.5 2.5 0 0 1-5 0Z" />
    <path d="M2.5 14 5 8l2.5 6a2.5 2.5 0 0 1-5 0ZM16.5 14 19 8l2.5 6a2.5 2.5 0 0 1-5 0Z" />
  </Svg>
);

export const IconMark = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 17l5-5 4 3 8-8" />
    <path d="M15 7h5v5" />
  </Svg>
);

export const IconNetwork = (p: IconProps) => (
  <Svg {...p}>
    <circle {...tone} cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="3" />
    <circle cx="4.5" cy="6" r="1.8" />
    <circle cx="19.5" cy="6" r="1.8" />
    <circle cx="12" cy="20.5" r="1.8" />
    <path d="m6 7.2 3.6 3M18 7.2l-3.6 3M12 15v3.7" />
  </Svg>
);

export const IconBlock = (p: IconProps) => (
  <Svg {...p}>
    <path {...tone} d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" />
    <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" />
    <path d="M4 7.5 12 12l8-4.5M12 12v9" />
  </Svg>
);

export const IconProgram = (p: IconProps) => (
  <Svg {...p}>
    <rect {...tone} x="6" y="6" width="12" height="12" rx="2.5" />
    <rect x="6" y="6" width="12" height="12" rx="2.5" />
    <path d="M9.5 2.5V6M14.5 2.5V6M9.5 18v3.5M14.5 18v3.5M2.5 9.5H6M2.5 14.5H6M18 9.5h3.5M18 14.5h3.5" />
  </Svg>
);

export const IconHedges = IconShieldSign;

export const IconOffset = (p: IconProps) => (
  <Svg {...p}>
    <path {...tone} d="M3 20V14l5-4 4 3 9-7v14H3Z" />
    <path d="M3 14l5-4 4 3 9-7" />
    <path d="M3 20h18" />
  </Svg>
);

export const IconWallet = (p: IconProps) => (
  <Svg {...p}>
    <path {...tone} d="M3.5 7.5A2.5 2.5 0 0 1 6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2.5 2.5 0 0 1-2.5-2.5v-10Z" />
    <path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2.5 2.5 0 0 1-2.5-2.5v-10Z" />
    <path d="M3.5 8.5h16.5M15.5 14h1.5" />
  </Svg>
);

export const IconPlus = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const IconSpark = (p: IconProps) => (
  <Svg {...p}>
    <path {...tone} d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
    <path d="M19 17v4M17 19h4" />
  </Svg>
);
