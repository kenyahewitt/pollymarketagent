import { formatUnits } from 'viem';
import { EVM_CHAINS, NATIVE, assertWalletContext, ensureAllowance, wallet } from './evm';
import { isEvmAddr, loadConfig } from './config';
import { atomicAmount, fetchWithTimeout } from './tradeSafety';

const API = 'https://aggregator-api.kyberswap.com';
const CLIENT = 'pollymarketagent';

export interface EvmQuote {
  chainId: number;
  tokenIn: string;
  tokenOut: string;
  amountIn: bigint;
  amountOut: string;
  amountOutUsd?: string;
  routeSummary: unknown;
  router: `0x${string}`;
  feeBps: number;
}

export async function quoteEvm(chainId: number, tokenIn: string, tokenOut: string, amount: string, decimalsIn: number): Promise<EvmQuote> {
  const c = EVM_CHAINS[chainId];
  if (!c || !isEvmAddr(tokenIn) || !isEvmAddr(tokenOut) || tokenIn.toLowerCase() === tokenOut.toLowerCase()) throw new Error('Select distinct valid tokens');
  const cfg = await loadConfig();
  const amountIn = atomicAmount(amount, decimalsIn);
  const q = new URLSearchParams({ tokenIn, tokenOut, amountIn: amountIn.toString() });
  const feeBps = isEvmAddr(cfg.feeReceiverEvm) ? cfg.platformFeeBps : 0;
  if (feeBps > 0) {
    q.set('feeAmount', String(feeBps));
    q.set('isInBps', 'true');
    q.set('chargeFeeBy', 'currency_in');
    q.set('feeReceiver', cfg.feeReceiverEvm);
  }
  const r = await fetchWithTimeout(`${API}/${c.kyber}/api/v1/routes?${q}`, { headers: { 'x-client-id': CLIENT } });
  const j = await r.json();
  if (!r.ok || !j?.data?.routeSummary) throw new Error(j?.message || `No route (${r.status})`);
  if (!isEvmAddr(j.data.routerAddress) || String(j.data.routeSummary.amountIn) !== amountIn.toString()) throw new Error('Invalid quote response');
  return {
    chainId, tokenIn, tokenOut, amountIn,
    amountOut: j.data.routeSummary.amountOut,
    amountOutUsd: j.data.routeSummary.amountOutUsd,
    routeSummary: j.data.routeSummary,
    router: j.data.routerAddress,
    feeBps,
  };
}

export async function executeEvm(q: EvmQuote, slippageBps: number): Promise<`0x${string}`> {
  const c = EVM_CHAINS[q.chainId];
  const { wc, pc, account } = await wallet(q.chainId);
  const r = await fetchWithTimeout(`${API}/${c.kyber}/api/v1/route/build`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-client-id': CLIENT },
    body: JSON.stringify({ routeSummary: q.routeSummary, sender: account, recipient: account, slippageTolerance: slippageBps }),
  });
  const j = await r.json();
  if (!r.ok || !j?.data?.data) throw new Error(j?.message || `Build failed (${r.status})`);
  const router = j.data.routerAddress as `0x${string}`;
  if (!isEvmAddr(router) || router.toLowerCase() !== q.router.toLowerCase()) throw new Error('Router mismatch — refusing to sign');
  if (BigInt(j.data.amountIn) !== q.amountIn || !/^0x[0-9a-fA-F]+$/.test(j.data.data)) throw new Error('Swap build does not match the quoted amount');
  const isNative = q.tokenIn.toLowerCase() === NATIVE.toLowerCase();
  if (!isNative) await ensureAllowance(q.chainId, q.tokenIn as `0x${string}`, router, q.amountIn);
  await assertWalletContext(q.chainId, account);
  const hash = await wc.sendTransaction({
    account, chain: c.chain, to: router, data: j.data.data,
    value: isNative ? q.amountIn : 0n,
  });
  const rc = await pc.waitForTransactionReceipt({ hash });
  if (rc.status !== 'success') throw new Error('Swap reverted');
  return hash;
}

export const fmt = (v: string | bigint, d: number, p = 6) => Number(formatUnits(BigInt(v), d)).toLocaleString(undefined, { maximumFractionDigits: p });
