# December 12, 2026 publication

Applies the two supplied Claude patches, followed by release corrections. This repository publishes the custom domain https://pollymarketagent.store/ from `gh-pages`; `main` contains the source. The four Netlify sites in the task are outside this remaining release and were left untouched.

## Behavior

- No operator bot deposit addresses, server signer, credential entry or seed input. Paper funds are explicitly simulated.
- Direct Jupiter/KyberSwap routes use the user’s connected wallet. Exact atomic amounts, changed/expired quote checks, bounded quote requests, router/amount and signer checks guard the handoff to the wallet. API-built transactions still require user review; this is not a full transaction-verification audit.
- Polymarket research remains. The supplied raw signer targeted retired V1 contracts, collateral and order schema. Authentication, approvals, orders and cancellation now fail closed at the library boundary; no stale approval requests or API credential storage remain. A validated V2 implementation is a separate prerequisite. See https://docs.polymarket.com/v2-migration .
- Fee receivers and vault addresses remain exactly as supplied: empty. No wallet was added to config.json, no contract deployed, no token approval or trade signed, and no funds spent. PolyVault remains unaudited and optional.
- Vault input validation rejects malformed token addresses instead of treating them as native currency; the deployment tool retains its returned contract address. Chain-specific reads do not silently query the currently selected wrong network.
- Netlify `_headers` are retained for portability but GitHub Pages does not apply them. A supported CSP subset and referrer policy are embedded in the HTML. Header-only HSTS, COOP, Permissions-Policy, frame-ancestors and X-Frame-Options cannot be configured through this static Pages release. HTTPS is enforced by the existing Pages configuration. No claim of quantum-safe wallet signatures is made.

## Build and checks

Use Node >=22.18, `npm ci`, `npm test`, `npm run build`. Tests cover exact spending conversion, quote identity/expiry, fail-closed region responses, and retired V1 rejection before wallet access. Fresh Playwright desktop/mobile checks use real public quote GETs and a synthetic connected provider; no private wallet profile, credentials or live wallet signing is used.

Vite upgraded to 7.3.8, compatible React plugin updated, unused Solidity compiler package removed from the website build. npm audit reports no high/critical findings, with four moderate findings along the existing web3.js -> jayson -> stream-json/uuid dependency chain. No forced incompatible SDK upgrade was applied. The minified client remains about 748 KB (235 KB gzip); code splitting remains a performance follow-up.

## Publishing

Preserve the existing `CNAME`, publish only `dist` plus `.nojekyll`/SPA 404, and never include source maps, runtime credentials, .env files, logs or bot data. Push new descendant commits, without force or rollback. Deployment IDs, exact artifact verification, public browser evidence and limitations are recorded outside this repository in `~/site-fix-20261212/REPORT.md`.
