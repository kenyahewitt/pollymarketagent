import { Buffer } from 'buffer';
import { PublicKey, VersionedTransaction } from '@solana/web3.js';
import { loadConfig } from './config';
import { fetchWithTimeout } from './tradeSafety';

(globalThis as unknown as { Buffer: typeof Buffer }).Buffer ??= Buffer;

const API = 'https://api.jup.ag/swap/v1';
export const WSOL = 'So11111111111111111111111111111111111111112';
export const USDC_SOL = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const TOKEN_PROGRAM = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ATA_PROGRAM = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');

function ata(owner: string, mint: string): string {
  return PublicKey.findProgramAddressSync(
    [new PublicKey(owner).toBuffer(), TOKEN_PROGRAM.toBuffer(), new PublicKey(mint).toBuffer()],
    ATA_PROGRAM,
  )[0].toBase58();
}

export interface SolQuote { raw: Record<string, unknown>; outAmount: string; priceImpactPct: string; feeAccount?: string; feeBps: number }

export async function quoteSol(inputMint: string, outputMint: string, amountAtomic: string, slippageBps: number): Promise<SolQuote> {
  new PublicKey(inputMint); new PublicKey(outputMint);
  if (inputMint === outputMint || BigInt(amountAtomic) <= 0n || BigInt(amountAtomic) > 18446744073709551615n) throw new Error('Invalid Solana swap amount or tokens');
  const cfg = await loadConfig();
  // Fee is collected in SOL or USDC only (fee receiver must hold those token accounts).
  const feeMint = [WSOL, USDC_SOL].includes(outputMint) ? outputMint : [WSOL, USDC_SOL].includes(inputMint) ? inputMint : null;
  let feeAccount: string | undefined;
  let feeBps = 0;
  if (cfg.feeReceiverSolana && feeMint && cfg.platformFeeBps > 0) {
    try { feeAccount = ata(cfg.feeReceiverSolana, feeMint); feeBps = cfg.platformFeeBps; } catch { /* bad receiver → no fee */ }
  }
  const q = new URLSearchParams({ inputMint, outputMint, amount: amountAtomic, slippageBps: String(slippageBps) });
  if (feeBps) q.set('platformFeeBps', String(feeBps));
  const r = await fetchWithTimeout(`${API}/quote?${q}`);
  const j = await r.json();
  if (!r.ok || !j.outAmount) throw new Error(j.error || `No route (${r.status})`);
  if (j.inputMint !== inputMint || j.outputMint !== outputMint || j.inAmount !== amountAtomic || j.slippageBps !== slippageBps) throw new Error('Quote response does not match the requested swap');
  return { raw: j, outAmount: j.outAmount, priceImpactPct: j.priceImpactPct, feeAccount, feeBps };
}

type Phantom = { signAndSendTransaction: (tx: VersionedTransaction) => Promise<{ signature: string }> };

export async function executeSol(q: SolQuote, user: string): Promise<string> {
  const ph = ((window as unknown as { phantom?: { solana?: Phantom } }).phantom?.solana ?? window.solana) as unknown as Phantom | undefined;
  if (!ph?.signAndSendTransaction) throw new Error('Phantom not found');
  const body: Record<string, unknown> = {
    quoteResponse: q.raw, userPublicKey: user, dynamicComputeUnitLimit: true, prioritizationFeeLamports: 'auto',
  };
  if (q.feeAccount) body.feeAccount = q.feeAccount;
  const r = await fetchWithTimeout(`${API}/swap`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok || !j.swapTransaction) throw new Error(j.error || `Swap build failed (${r.status})`);
  const tx = VersionedTransaction.deserialize(Buffer.from(j.swapTransaction, 'base64'));
  if (tx.message.header.numRequiredSignatures !== 1 || tx.message.staticAccountKeys[0]?.toBase58() !== user) throw new Error('Swap transaction signer mismatch');
  const { signature } = await ph.signAndSendTransaction(tx);
  return signature;
}

export async function solTokenDecimals(mint: string): Promise<number> {
  if (mint === WSOL) return 9;
  if (mint === USDC_SOL) return 6;
  new PublicKey(mint);
  const r = await fetchWithTimeout(`https://api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`);
  const j = await r.json().catch(() => []);
  const t = Array.isArray(j) ? j.find((x: { id?: string }) => x.id === mint) : null;
  if (!t || typeof t.decimals !== 'number') throw new Error('Unknown token decimals');
  return t.decimals;
}
