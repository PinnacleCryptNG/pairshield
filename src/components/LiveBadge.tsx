import type { ReactNode } from 'react';

type Tone = 'live' | 'demo' | 'closed' | 'warn';

/** Status pill with a beacon. Live pulses; demo and closed stay still. */
export function LiveBadge({ tone = 'live', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="live-badge" data-tone={tone}>
      <span className="beacon" aria-hidden="true" />
      {children}
    </span>
  );
}
