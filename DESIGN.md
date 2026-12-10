# Design

PairShield is a brace: two legs carrying one load. Deep ink-navy ground, ivory type. Each leg owns a color, so you can see which instrument a number belongs to. Green and red only ever mean money won or lost.

## Color

| Token | Value | Role |
| --- | --- | --- |
| bg | `#0a0f1c` | Page |
| bg-2 | `#0e1525` | Panels |
| raised | `#141d31` | Selected rows, tooltips |
| ink | `#edf1f7` | Primary text, primary buttons |
| ink-2 | `#a9b3c6` | Secondary text |
| ink-3 | `#7f8aa1` | Labels and metadata |
| iris | `#a99bff` | The pm-AMM leg |
| ember | `#ffb547` | The Phoenix perp leg |
| gain | `#34d399` | Positive money, the shielded band |
| loss | `#ff6a6a` | Negative money, liquidation distance |

## Type

- Display: Sentient 500. Headlines, market question, modal titles.
- UI: Geist 400/500/600 with tabular figures for every number.

## Layout

- Landing: headline left, live shield simulator right (runs `simulateHybridStrategy`). A three-step "how it pairs" sequence, then the proof row.
- App, ≥1280px: markets | ticket | risk + payoff. 960–1280px: markets beside ticket, analysis below. <960px: single column with a sticky sign dock.

## Motion

- Landing load: headline words rise in, the simulator card settles, both curves draw, then the market "drops" 12% on its own to show the shield catching it. One sequence, about 2.6s, then idle.
- Responses to the user: selection pills slide (`layoutId`), numbers roll to their new value, payoff curves morph instead of jumping, the risk guard springs up and its outcome bars grow from zero, the positions drawer slides in.
- `prefers-reduced-motion` turns all of it off (`MotionConfig reducedMotion="user"` plus a CSS guard).
