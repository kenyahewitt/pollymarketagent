> December 12, 2026 release: custom domain hosted by the `pollymarketagent` Netlify project in team `kenyahewitt`; GitHub Pages is a retained mirror. See [RELEASE_NOTES.md](RELEASE_NOTES.md). The optional vault and fees are unconfigured. Direct wallet swaps are available for user review; Polymarket is research-only while its V1 integration is retired. No operator wallet receives deposits.

# PollyMarketAgent

Multi-mode trading agent for **pollymarketagent.store**:

1. **PRIMARY — EVM + Solana Sniper** — Connect wallet → fund dedicated agent wallet → activate auto sniper (paper/simulate by default).
2. **SECONDARY — Polymarket** — Gamma + CLOB public reads, order book, explainable fair-value heuristic, prepare-ticket (no unattended signing).

## Quick start

```bash
npm install
npm run dev
```

Build:

```bash
npm run build
npm run preview
```

## Security model

- The UI **never** asks for seed phrases or private keys.
- Paper mode uses a labeled simulated balance. It creates no deposit address or wallet seed.
- Live swaps request signatures from the user’s connected wallet. This static release has no server signer or stored operator key.
- Hard rate limit: **max 20 trades per 15 minutes** (enforced in `src/lib/rateLimit.ts` + sniper engine).
- Kill switch, max order size, max session loss.

## Paper prices

Sniper paper mode fetches public prices from:

- DexScreener (`https://api.dexscreener.com`)
- Jupiter price API (`https://api.jup.ag/price/v2`) for Solana

If APIs fail or a chain (e.g. Robinhood 4663) is sparse, a deterministic synthetic series keeps the paper loop runnable.

## Pre-seed watchlist

| Symbol | Chain | Address |
|--------|-------|---------|
| MCCAT | Solana | `C2WtD354XEvS9gzpJDLqzqkADq7wUtmJg1UzUdmL5a21` |
| CCAT | Robinhood 4663 | `0x78fA081f53ef51cf95d2cF6960c9bf19d05cBc9f` |
| LOOPS | Solana | `7pXbrpmkZuixoqLEWJF5gZ1fwKSwvwkLmiuMHQ7eDTDS` |

Paste additional CAs for Solana, Ethereum, Base, or Robinhood 4663.

## Paper HYPE short

A one-shot **paper** short on Hyperliquid HYPE, separate from the MCCAT / CCAT / LOOPS sniper:

- Live mark from `https://api.hyperliquid.xyz/info` (`metaAndAssetCtxs`, coin `HYPE`)
- Fixed size: 0.04 HYPE, 1x isolated paper margin, stop-loss $67.00, take-profit $63.50
- A price tick closes the position at those levels and records a paper fill in `localStorage`
- Always `mode: 'paper'`. No live order, no funds, no private keys.

See `docs/hyperliquid-live-backend-plan.md` for a plan-only note on a future live backend (not implemented).

## Polymarket

- Markets: `https://gamma-api.polymarket.com`
- Book: `https://clob.polymarket.com`
- Prepare ticket only — no automatic signing.

## Deploy on Netlify + custom domain

1. Push this repo (or connect the folder) to Netlify.
2. Build command: `npm run build` · Publish directory: `dist` (see `netlify.toml`).
3. Domain: add **pollymarketagent.store** in Netlify → Domain management → Add custom domain → follow DNS (apex + `www` if desired).
4. Runtime public settings are in `public/config.json`. Keep fee receivers and vault addresses empty until the owner configures them. Never put credentials or wallet secrets in public config or `VITE_*` variables.

SPA fallback is configured via `[[redirects]]` → `/index.html`.

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc --noEmit` + Vite production build |
| `npm run preview` | Preview `dist` locally |

## Stack

Vite · React 18 · TypeScript · plain CSS (dark fintech UI) · thin EIP-1193 / Phantom connectors.
