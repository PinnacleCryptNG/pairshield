# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A person on Solana devnet who wants to hedge a prediction-market thesis with a Phoenix perpetual, and see the payoff before they sign. Confirmed by the app copy, the pre-sign risk guard, and the owner’s redesign brief.

## Product Purpose

PairShield is one interface for two instruments: mint a YES + NO set on PREDICT pm-AMM and record a paired Phoenix perp intent in the same Solana devnet transaction, after a pre-sign net PnL simulation. Success is a signed hedge the user understood before the wallet opened.

## Positioning

The pm-AMM leg executes on-chain. The Phoenix perp leg is committed as a paired intent (live perp fills need a Phoenix trader account). The pre-sign risk guard shows liquidation distance and a payoff matrix before signing. That pairing is the product.

## Operating Context

Solana devnet. Wallets: Phantom and Solflare. Collateral is USDG. Markets come from pm-AMM, with labeled demo markets when a market is not executable. Perp quotes come from the Phoenix API, with marked fallback prices when the API is unreachable. Positions are saved in this browser. A devnet SOL faucet sits in the app header. The same build is served from a site root and from GitHub Pages (`base: './'`).

## Capabilities and Constraints

Keep every current feature, data flow, wallet path, market path, and link target. Visual and layout work only. Copy keeps its meaning. Do not merge and do not deploy from this redesign.

Confirmed controls: landing enter, market list (open and closed), USDG pool creation, perp selection, YES/NO and long/short, capital, split, and leverage, payoff chart, risk modal, sign and execute, positions drawer, devnet faucet, telemetry strip (RPC slot, pm-AMM address, verified hedges, wallet tx count, estimated offset).

## Brand Commitments

Name: PairShield. Network label: Devnet. Product line: PREDICT pm-AMM × Phoenix Flight. The owner required a real logo mark, one icon set at one stroke weight, no emoji, no gradient headline, no gradient or glow buttons, no nested cards, one accent plus green and red only for gains and losses, two fonts at most (not Inter, Arial, or the system default), a single homepage load moment of 200–400ms, and hover feedback that does not move neighboring elements. Reduced motion is respected. Feel references, not layouts to copy: tempo.com, gregskril.com, uimaxx.ing, dapan.es.

## Evidence on Hand

Before screenshots in the task: desktop landing hero, phone landing hero, main trading view, pre-sign risk guard. Live reference: https://pairshield.github.io/pairshield/. No testimonials, customers, or production volume figures beyond the copy already on the page (310+ devnet markets, atomic 1-tx, pre-sign simulator, $0 devnet cost).

## Product Principles

- Show the hedge before the signature.
- Numbers are the interface. Align them and do not let them collide with labels.
- One surface, divided by space and rules, for both instruments.
- Devnet is a place to try the real path, not a costume.

## Accessibility & Inclusion

The redesign must stay readable at 390, 768, 1280, and 1440 pixels, keep contrast at WCAG AA, label icon-only controls, and honor `prefers-reduced-motion`. No separate accessibility standard was named beyond that.

## Interview note

This record was written from the repository and the owner’s redesign brief. The session is unattended, so the init interview was not run as a live round. Facts above are taken from those sources. Visual decisions are not recorded here.
