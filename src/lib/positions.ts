import { useCallback, useEffect, useState } from 'react';

export const POSITIONS_KEY = 'pairshield.positions.v1';
const CHANGE_EVENT = 'pairshield:positions';

export interface PositionRecord {
  id: string;
  createdAt: number;
  signature: string;
  cluster: 'devnet';
  marketPubkey: string;
  marketTitle: string;
  stance: 'YES' | 'NO';
  pmUsdc: number;
  perpSymbol: string;
  perpDirection: 'LONG' | 'SHORT';
  leverage: number;
  perpMarginUsdc: number;
}

function read(): PositionRecord[] {
  try {
    const raw = window.localStorage.getItem(POSITIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PositionRecord[]) : [];
  } catch {
    return [];
  }
}

function write(list: PositionRecord[]): void {
  try {
    window.localStorage.setItem(POSITIONS_KEY, JSON.stringify(list.slice(0, 100)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Storage can be blocked (private mode). The session still works, it just won't persist.
  }
}

/** Live, localStorage-backed list of this browser's on-chain PairShield executions. */
export function usePositions(): {
  positions: PositionRecord[];
  add: (p: PositionRecord) => void;
  clear: () => void;
} {
  const [positions, setPositions] = useState<PositionRecord[]>(() => read());

  useEffect(() => {
    const sync = () => setPositions(read());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const add = useCallback((p: PositionRecord) => {
    write([p, ...read()]);
  }, []);

  const clear = useCallback(() => write([]), []);

  return { positions, add, clear };
}
