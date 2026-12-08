export interface CurvePoint {
  move: number; // underlying move in %
  unhedged: number; // USDC PnL of an unhedged perp on the full capital
  hybrid: number; // USDC PnL of PairShield: perp leg + pm-AMM leg
}

export interface StrategySimulation {
  totalCapitalUsdc: number;
  pmAllocationUsdc: number;
  perpMarginUsdc: number;
  perpNotionalUsdc: number;
  entryPrice: number;
  liquidationPrice: number;
  distanceToLiqPct: number;
  pmSideProbability: number;
  pmShares: number;
  pmMaxPayout: number;
  scenarios: {
    label: string;
    assetMovePct: number;
    eventResolvesYes: boolean;
    perpPnl: number;
    pmPnl: number;
    netPnl: number;
  }[];
  curve: CurvePoint[];
  safetyWarning: string | null;
}

export interface SimulationInput {
  totalUsdc: number;
  hedgeRatioPct: number; // share of capital on the pm-AMM leg
  eventProbYes: number; // 0..1, pm-AMM YES price (on-chain when available)
  userStance: 'YES' | 'NO';
  perpDirection: 'LONG' | 'SHORT';
  entryPrice: number;
  leverage: number;
}

const MAINTENANCE_MARGIN = 0.03;

/**
 * Pre-sign simulation. Assumptions (also shown in the UI):
 *  - pm-AMM leg is a binary share bought at the side's current probability, no slippage.
 *  - The event resolves in the direction of the underlying move (the thesis correlation).
 *  - Perp PnL is linear in the move and clamped at the posted margin (liquidation floor).
 */
export function simulateHybridStrategy(input: SimulationInput): StrategySimulation {
  const pmAllocationUsdc = round2((input.totalUsdc * input.hedgeRatioPct) / 100);
  const perpMarginUsdc = round2(input.totalUsdc - pmAllocationUsdc);
  const perpNotionalUsdc = perpMarginUsdc * input.leverage;

  const sideProb = clamp(
    input.userStance === 'YES' ? input.eventProbYes : 1 - input.eventProbYes,
    0.01,
    0.99
  );
  const pmShares = pmAllocationUsdc > 0 ? pmAllocationUsdc / sideProb : 0;
  const pmMaxPayout = pmShares; // each share redeems for 1 USDG on the winning side

  const liqMovePct = Math.max(0.01, 1 / input.leverage - MAINTENANCE_MARGIN);
  const liquidationPrice =
    input.perpDirection === 'LONG'
      ? input.entryPrice * (1 - liqMovePct)
      : input.entryPrice * (1 + liqMovePct);

  const perpPnl = (move: number, margin: number, notional: number): number => {
    if (margin <= 0) return 0;
    const raw = input.perpDirection === 'LONG' ? notional * move : -notional * move;
    return Math.max(-margin, raw);
  };

  const pmPnl = (eventYes: boolean): number => {
    if (pmAllocationUsdc <= 0) return 0;
    const won = (input.userStance === 'YES') === eventYes;
    return won ? pmMaxPayout - pmAllocationUsdc : -pmAllocationUsdc;
  };

  const scenarioDefs = [
    { label: 'Event hits, stock surges (+12%)', move: 12, eventYes: true },
    { label: 'Sideways chop (+1%)', move: 1, eventYes: false },
    { label: 'Event misses, stock drops (-10%)', move: -10, eventYes: false },
  ];

  const scenarios = scenarioDefs.map((s) => {
    const perp = perpPnl(s.move / 100, perpMarginUsdc, perpNotionalUsdc);
    const pm = pmPnl(s.eventYes);
    return {
      label: s.label,
      assetMovePct: s.move,
      eventResolvesYes: s.eventYes,
      perpPnl: round2(perp),
      pmPnl: round2(pm),
      netPnl: round2(perp + pm),
    };
  });

  const curve: CurvePoint[] = [];
  for (let m = -20; m <= 20; m++) {
    const move = m / 100;
    const eventYes = m >= 0;
    const unhedged = perpPnl(move, input.totalUsdc, input.totalUsdc * input.leverage);
    const hybrid =
      perpPnl(move, perpMarginUsdc, perpNotionalUsdc) + pmPnl(eventYes);
    curve.push({ move: m, unhedged: round2(unhedged), hybrid: round2(hybrid) });
  }

  const safetyWarning =
    input.leverage >= 10
      ? `High leverage (${input.leverage}x): a ${(liqMovePct * 100).toFixed(1)}% adverse move liquidates the Phoenix perp leg. The pm-AMM leg is capped at its posted USDG.`
      : null;

  return {
    totalCapitalUsdc: input.totalUsdc,
    pmAllocationUsdc,
    perpMarginUsdc,
    perpNotionalUsdc,
    entryPrice: input.entryPrice,
    liquidationPrice,
    distanceToLiqPct: liqMovePct * 100,
    pmSideProbability: sideProb,
    pmShares,
    pmMaxPayout,
    scenarios,
    curve,
    safetyWarning,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
