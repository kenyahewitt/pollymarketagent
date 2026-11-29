# Live Hyperliquid HYPE short — plan only

Status: **plan only**. The site ships a paper short on PollyMarketAgent. No live Hyperliquid signer, no deposit flow, and no order-placement code is in this repo. Do not implement or enable live trading from this document alone. Devon signs every live step.

This is not a toggle on the existing “live mode” copy (`AGENT_PRIVATE_KEY` for EVM/Solana sniper signing). A HYPE short is a Hyperliquid perp and needs its own wallet, collateral, and risk path.

## Architecture

Preferred path: **Devon-signed Hyperliquid API / agent wallet**.

- Devon creates (or designates) a Hyperliquid account and deposits USDC himself.
- He authorizes an *API / agent wallet* that can **place and cancel orders but cannot withdraw**. Withdrawals stay on his main account key, which never sits on the Mac mini or in this repo.
- A small Mac mini worker (LaunchAgent, same pattern as the Keystone bots) would:

  1. Read the HYPE mark from `https://api.hyperliquid.xyz/info` (`metaAndAssetCtxs`).
  2. If Devon has approved a specific ticket (size, leverage, SL, TP), sign an order with the agent key and submit it to Hyperliquid.
  3. Place **reduce-only** stop-loss and take-profit immediately after the entry fill, and monitor them.
  4. Expose a local, read-only status feed (flat / open / PnL). The public GitHub Pages site stays paper-only and never receives the agent key.

Alternative, not preferred: a server-held signer (hot key on the Mac). That can trade *and* is a custody risk. If it were ever used, it must be a withdraw-disabled agent key, not the main account key, and still require Devon’s explicit yes for every new order or size change. The documented EVM/Solana `AGENT_PRIVATE_KEY` must not be reused for Hyperliquid.

The PollyMarketAgent site, the Furbi `127.0.0.1:8787` dashboard, and the Keystone Polymarket bots (BTC ladder / BTC long-short) are the wrong venues for this live order. They do not speak the Hyperliquid order protocol.

## USDC funding (Devon does this)

1. Open a Hyperliquid account with a wallet Devon controls (browser or official app). NEO / this repo does not hold the key.
2. Bridge or send **USDC** to that Hyperliquid account (Arbitrum deposit is the usual path; confirm the current official deposit flow at the time of funding).
3. Move enough USDC into the **perps** account to cover 1x isolated margin for 0.04 HYPE (about $2.63 at a $65.75 mark, plus a small buffer for fees and mark movement).
4. Create an API / agent wallet with **trading enabled, withdrawals disabled**. Store that key only in the Mac’s offline secrets layout, never in `VITE_*`, never in the GitHub Pages bundle, never in chat.
5. Confirm the perps available balance in words before any live ticket is signed.

No one else moves these funds. A blocked or declined sign is final.

## Risk caps

Reuse the standing house limits unless Devon raises them in his own words:

- **$3 per trade** notional cap. 0.04 HYPE is the largest valid lot under that cap at current prices (0.05 HYPE is about $3.28 and would breach it). Size is fixed unless he approves a new lot.
- **Max 25% of the Hyperliquid perps wallet** in this position. Recheck the live balance at approval time; do not use the Moby Solana wallet as the denominator.
- **1x isolated** unless Devon explicitly chooses 2x. Isolated limits loss to the margin on this short. Do not use cross margin for the first live ticket.
- **Kill switch**: a local halt file / LaunchAgent stop that cancels open HYPE orders and does not place new ones. Manual close remains Devon’s to sign if the agent wallet cannot be used.
- Session and daily loss caps should default to the same conservative desk rules as Keystone ($3 / shared open cap) until he writes new numbers.
- Paper fills on pollymarketagent.store never count as live risk and never trigger a live order.

## Reduce-only SL / TP

After a live entry fill:

- Stop-loss trigger **$67.00**, reduce-only, so it can only close the short (never flip long).
- Take-profit trigger **$63.50**, also reduce-only.
- If the mark has already moved through the level, use a reduce-only market close rather than resting a stale trigger.
- Confirm both exit legs are working after the entry; if either is missing, halt and tell Devon. Do not leave an unprotected short.

Hyperliquid trigger order fields must be set on the live backend; the paper card only simulates these levels.

## Where it would run

- **Host:** Devon’s Mac mini, as a LaunchAgent next to the Keystone bots (for example `com.keystone.*` / `com.polly.*` style), not on GitHub Pages and not as a Netlify function.
- **Working directory:** a new folder under the Keystone / Furbi tree, *not* `~/furbi-bots/agent-secrets` (that is the live Sol sniper) and *not* the public `kenyahewitt/pollymarketagent` repo.
- **Network:** localhost status only, or a read-only dashboard bind; no public signer endpoint.
- **Keep alive:** launchd, like the other desk bots. Do not stop existing live bots to run this.
- The public site remains a paper UI. It must not call a live order endpoint.

## What Devon must sign or confirm

Before any live code is written or a LaunchAgent is installed:

1. Yes to implementing this plan (this document is not that yes).
2. Which Hyperliquid account, and confirmation that the API / agent wallet is withdraw-disabled.

Before any live order:

3. That the perps USDC balance is funded and sufficient.
4. The ticket in words: short HYPE on Hyperliquid, 0.04 HYPE, ~live notional, 1x isolated, market or named limit, SL $67.00, TP $63.50, paper already tested.
5. Sign the entry (and, if the wallet UX requires it, the reduce-only SL/TP) himself, or give an explicit yes for that exact ticket if the agent wallet is to place it.
6. Any later size, leverage, or restart needs a new yes. A declined or blocked sign is final.

No keys are printed in this plan. No funds are moved by publishing it.
