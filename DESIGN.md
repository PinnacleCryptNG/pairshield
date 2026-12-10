# Design

PairShield reads as a clearing sheet: one light surface, hairline rules, and a single Prussian action color. Green and red are reserved for gains and losses.

## Color

| Token | Value | Role |
| --- | --- | --- |
| canvas | `#e7edf2` | Page |
| canvas-raised | `#f7f9fb` | Tooltips, slider thumb |
| ink | `#14202c` | Primary text |
| ink-soft | `#3a4a5c` | Secondary text |
| ink-faint | `#4d5e70` | Metadata |
| rule | `#c5d0db` | Dividers |
| rule-strong | `#6e8499` | Control borders |
| accent | `#0c3b66` | Logo, primary buttons, selection, probability fill |
| accent-hover | `#0a3258` | Primary hover |
| on-accent | `#f4f8fb` | Text on accent |
| gain | `#0d6b3c` | Positive money only |
| loss | `#9f2218` | Negative money and adverse percents only |
| tint | `#d5e2ee` | Selected row |

Checked pairs are at least 4.5:1 for text.

## Type

- Display: Bricolage Grotesque, self-hosted, headlines and the selected market title.
- UI: Atkinson Hyperlegible, self-hosted, body, controls, and every number.
- Numbers use tabular figures. Money is `$1,234.56`. Signed money is `+$1,234.56` or `−$1,234.56`. Percents carry a sign. Prices in the market list are cents (`68¢`).

## Layout

The landing is a header, a scrolling status line, a two-column first view (headline and the risk bars), and a four-stat footer. Below 860px the columns stack and the text links hide so Enter App stays one line.

The app is two columns divided by a rule. Markets are one list with Open and Closed tabs. The ticket is a form: stance, direction, three sliders, liquidation and payout, then the sign button, then the payoff chart.

Modals and the positions drawer are flat panels on a dim scrim. They trap focus, close on Escape, and stack the payoff matrix under 420px.

## Icons and motion

Lucide at stroke 1.5. The logo is three bars at the same stroke. The homepage bars scale up once over 320ms. `prefers-reduced-motion` skips that scale and the button press. Hover changes color only.

## Not in this system

No gradients, glows, glass, or nested cards. No second accent. shadcn is not installed: the sheet does not use its card kit, and the tokens live in `src/index.css`.
