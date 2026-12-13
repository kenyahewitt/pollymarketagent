# December 12, 2026 publication

Applies the two supplied Claude patches, followed by release corrections. The task file identified GitHub Pages, but live DNS/HTTP and the authenticated Netlify account show that https://pollymarketagent.store/ is now served by Netlify project `3ad69d00-bbe3-466f-ac44-dd0f9607098a`, team `kenyahewitt`. `main` contains the source; `gh-pages` is retained as a static mirror with its original CNAME. No DNS changes were made. The four Netlify sites in the task are outside this remaining release and were left untouched.

## Behavior

- No operator bot deposit addresses, server signer, credential entry or seed input. Paper funds are explicitly simulated.
- Direct Jupiter/KyberSwap routes use the user’s connected wallet. Exact atomic amounts, changed/expired quote checks, bounded quote requests, router/amount and signer checks guard the handoff to the wallet. API-built transactions still require user review; this is not a full transaction-verification audit.
- Polymarket research remains. The supplied raw signer targeted retired V1 contracts, collateral and order schema. Authentication, approvals, orders and cancellation now fail closed at the library boundary; no stale approval requests or API credential storage remain. A validated V2 implementation is a separate prerequisite. See https://docs.polymarket.com/v2-migration .
- Fee receivers and vault addresses remain exactly as supplied: empty. No wallet was added to config.json, no contract deployed, no token approval or trade signed, and no funds spent. PolyVault remains unaudited and optional.
- Vault input validation rejects malformed token addresses instead of treating them as native currency; the deployment tool retains its returned contract address. Chain-specific reads do not silently query the currently selected wrong network.
- The primary Netlify site applies `_headers`, including CSP, HSTS, COOP, Permissions-Policy, frame-ancestors, X-Frame-Options and nosniff. The four public RPC hosts used for balance reads are explicitly allowed. A supported CSP subset and referrer policy are also embedded in HTML for the Pages mirror; Pages cannot apply `_headers`. No claim of quantum-safe wallet signatures is made.

## Build and checks

Use Node >=22.18, `npm ci`, `npm test`, `npm run build`. Tests cover exact spending conversion, quote identity/expiry, fail-closed region responses, and retired V1 rejection before wallet access. Fresh Playwright desktop/mobile checks use real public quote GETs and a synthetic connected provider; no private wallet profile, credentials or live wallet signing is used.

Vite upgraded to 7.3.8, compatible React plugin updated, unused Solidity compiler package removed from the website build. npm audit reports no high/critical findings, with four moderate findings along the existing web3.js -> jayson -> stream-json/uuid dependency chain. No forced incompatible SDK upgrade was applied. The minified client remains about 748 KB (235 KB gzip); code splitting remains a performance follow-up.

## Publishing

Preserve the existing `CNAME` in the Pages mirror. Publish only `dist` plus `.nojekyll`/SPA 404 to Netlify and the mirror, and never include source maps, runtime credentials, .env files, logs or bot data. Push new descendant commits, without force or rollback. Deployment IDs, exact artifact verification, public browser evidence and limitations are recorded outside this repository in `~/site-fix-20261212/REPORT.md`.
