# Design

PairShield is a night desk. Near-black ground, ivory type, one gold action color. Green and red appear only on gains and losses.

## References

The mood is borrowed, not copied. See the pull request for the five sources and the one thing taken from each.

## Color

| Token | Value | Role |
| --- | --- | --- |
| canvas | `#090b10` | Page |
| canvas-raised | `#141820` | Tooltips and the modal field |
| ink | `#f6f1e7` | Primary text |
| ink-soft | `#c8c2b8` | Secondary text |
| ink-faint | `#9c968c` | Labels and metadata |
| rule | `rgba(246, 241, 231, 0.14)` | Dividers |
| rule-strong | `rgba(246, 241, 231, 0.34)` | Control borders |
| accent | `#e4b15a` | Logo, primary buttons, selection, probability fill |
| accent-hover | `#f0c56e` | Primary hover |
| on-accent | `#1a1408` | Text on gold |
| gain | `#3dce8e` | Positive money only |
| loss | `#ff6a6a` | Negative money and adverse percents only |
| tint | `rgba(228, 177, 90, 0.14)` | Selected row |

Text pairs are at least 4.5:1.

## Type

- Display: Sentient, self-hosted, weight 500. Headlines and the selected market question.
- UI: Geist, self-hosted, weights 400, 500, and 600. Body, controls, and every number.
- Geist has tabular figures and no slashed-zero feature. Prices stay open: `$420.00`.
- Money is `$1,234.56`. Signed money is `+$1,234.56` or `−$1,234.56`. Market prices in the list stay in cents.

## Layout

The wordmark is only the mark and the name. Network, slot, pm-AMM, hedges, and the estimated offset are a separate labeled rail. The protocol line sits in the hero, and again on its own row under the app header.

Markets are one list with Open and Closed tabs. The ticket shows stance, direction, size, then liquidation and payout beside the sign button. The payoff chart follows.

## Motion

The hero curve draws in over 380ms. The bars under it settle over 320ms each, staggered by 12ms. Hovering a bar changes its color and the buffer readout, not its size. A slow opacity tick marks Devnet as live. `prefers-reduced-motion` skips the draw, the stagger, and the tick.
