import { maxUint256 } from 'viem';
import { CLOB_API } from './constants';
import { ERC20_ABI, wallet } from './evm';
import { loadConfig } from './config';

const POLYGON = 137;

/** Fail closed: if the check can't be completed, trading stays disabled. */
export async function checkGeoblock(): Promise<{ blocked: boolean; country?: string; reason?: string }> {
  try {
    const r = await fetch('https://polymarket.com/api/geoblock', { cache: 'no-store' });
    if (!r.ok) return { blocked: true, reason: `Region check failed (${r.status})` };
    const j = await r.json();
    return { blocked: !!j.blocked, country: j.country };
  } catch {
    return { blocked: true, reason: 'Region check unavailable — trading disabled to stay compliant.' };
  }
}

interface Creds { apiKey: string; secret: string; passphrase: string; address: string }
const CREDS_KEY = 'pma_poly_creds_session';

function getCreds(address: string): Creds | null {
  try {
    const c = JSON.parse(sessionStorage.getItem(CREDS_KEY) || 'null') as Creds | null;
    return c && c.address.toLowerCase() === address.toLowerCase() ? c : null;
  } catch { return null; }
}

async function l1Headers(address: `0x${string}`, nonce = 0) {
  const { wc } = await wallet(POLYGON);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = await wc.signTypedData({
    account: address,
    domain: { name: 'ClobAuthDomain', version: '1', chainId: POLYGON },
    types: { ClobAuth: [
      { name: 'address', type: 'address' },
      { name: 'timestamp', type: 'string' },
      { name: 'nonce', type: 'uint256' },
      { name: 'message', type: 'string' },
    ] },
    primaryType: 'ClobAuth',
    message: { address, timestamp, nonce: BigInt(nonce), message: 'This message attests that I control the given wallet' },
  });
  return { POLY_ADDRESS: address, POLY_SIGNATURE: signature, POLY_TIMESTAMP: timestamp, POLY_NONCE: String(nonce) };
}

/** Derives (or creates) the user's own Polymarket API key. Stored for this browser session only. */
export async function polyLogin(): Promise<Creds> {
  const { account } = await wallet(POLYGON);
  const existing = getCreds(account);
  if (existing) return existing;
  let h = await l1Headers(account);
  let r = await fetch(`${CLOB_API}/auth/derive-api-key`, { headers: h });
  if (!r.ok) {
    h = await l1Headers(account);
    r = await fetch(`${CLOB_API}/auth/api-key`, { method: 'POST', headers: h });
  }
  const j = await r.json();
  if (!j.apiKey) throw new Error(j.error || 'Polymarket login failed');
  const c: Creds = { apiKey: j.apiKey, secret: j.secret, passphrase: j.passphrase, address: account };
  sessionStorage.setItem(CREDS_KEY, JSON.stringify(c));
  return c;
}

function b64ToBytes(s: string) {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (ch) => ch.charCodeAt(0));
}

async function l2Headers(c: Creds, method: string, path: string, body = '') {
  const ts = Math.floor(Date.now() / 1000).toString();
  const key = await crypto.subtle.importKey('raw', b64ToBytes(c.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ts + method + path + body)));
  const b64 = btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_');
  return {
    POLY_ADDRESS: c.address, POLY_SIGNATURE: b64, POLY_TIMESTAMP: ts,
    POLY_API_KEY: c.apiKey, POLY_PASSPHRASE: c.passphrase,
  };
}

async function getJson(path: string) {
  const r = await fetch(`${CLOB_API}${path}`);
  if (!r.ok) throw new Error(`${path} ${r.status}`);
  return r.json();
}

export async function marketParams(tokenId: string) {
  const [tick, neg, fee] = await Promise.all([
    getJson(`/tick-size?token_id=${tokenId}`).catch(() => ({ minimum_tick_size: 0.01 })),
    getJson(`/neg-risk?token_id=${tokenId}`).catch(() => ({ neg_risk: false })),
    getJson(`/fee-rate?token_id=${tokenId}`).catch(() => ({ base_fee: 0 })),
  ]);
  return { tick: Number(tick.minimum_tick_size) || 0.01, negRisk: !!neg.neg_risk, feeRateBps: Number(fee.base_fee) || 0 };
}

/** One-time token approvals so the Polymarket exchange can settle the user's own orders. */
export async function polyApprove(negRisk: boolean) {
  const cfg = (await loadConfig()).polymarket;
  const { wc, pc, account } = await wallet(POLYGON);
  const spenders = negRisk ? [cfg.negRiskExchange, cfg.negRiskAdapter] : [cfg.exchange];
  const CTF_ABI = [
    { type: 'function', name: 'isApprovedForAll', stateMutability: 'view', inputs: [{ name: 'o', type: 'address' }, { name: 'op', type: 'address' }], outputs: [{ type: 'bool' }] },
    { type: 'function', name: 'setApprovalForAll', stateMutability: 'nonpayable', inputs: [{ name: 'op', type: 'address' }, { name: 'ok', type: 'bool' }], outputs: [] },
  ] as const;
  for (const s of spenders) {
    const allowance = (await pc.readContract({ address: cfg.collateral, abi: ERC20_ABI, functionName: 'allowance', args: [account, s] })) as bigint;
    if (allowance < 10n ** 30n) {
      const h = await wc.writeContract({ account, chain: undefined, address: cfg.collateral, abi: ERC20_ABI, functionName: 'approve', args: [s, maxUint256] });
      await pc.waitForTransactionReceipt({ hash: h });
    }
    const ok = (await pc.readContract({ address: cfg.ctf, abi: CTF_ABI, functionName: 'isApprovedForAll', args: [account, s] })) as boolean;
    if (!ok) {
      const h = await wc.writeContract({ account, chain: undefined, address: cfg.ctf, abi: CTF_ABI, functionName: 'setApprovalForAll', args: [s, true] });
      await pc.waitForTransactionReceipt({ hash: h });
    }
  }
}

export async function collateralBalance(): Promise<bigint> {
  const cfg = (await loadConfig()).polymarket;
  const { pc, account } = await wallet(POLYGON);
  return (await pc.readContract({ address: cfg.collateral, abi: ERC20_ABI, functionName: 'balanceOf', args: [account] })) as bigint;
}

const decimalsOf = (tick: number) => Math.max(0, Math.round(-Math.log10(tick)));
const toUnits = (x: number) => BigInt(Math.round(x * 1e6));

/** Signs a limit order with the user's own wallet (EOA, signatureType 0) and posts it. */
export async function placeLimitOrder(p: { tokenId: string; side: 'BUY' | 'SELL'; price: number; size: number }) {
  const cfg = (await loadConfig()).polymarket;
  const creds = await polyLogin();
  const { wc, account } = await wallet(POLYGON);
  const { tick, negRisk, feeRateBps } = await marketParams(p.tokenId);
  const pd = decimalsOf(tick);
  const price = Number(p.price.toFixed(pd));
  if (!(price >= tick && price <= 1 - tick)) throw new Error(`Price must be between ${tick} and ${1 - tick}`);
  const size = Math.floor(p.size * 100) / 100;
  if (size <= 0) throw new Error('Size too small');
  const notional = Math.round(size * price * 10 ** (pd + 2)) / 10 ** (pd + 2);
  const makerAmount = p.side === 'BUY' ? toUnits(notional) : toUnits(size);
  const takerAmount = p.side === 'BUY' ? toUnits(size) : toUnits(notional);
  const salt = BigInt(Math.floor(Math.random() * 2 ** 48));
  const order = {
    salt, maker: account, signer: account, taker: '0x0000000000000000000000000000000000000000' as `0x${string}`,
    tokenId: BigInt(p.tokenId), makerAmount, takerAmount, expiration: 0n, nonce: 0n,
    feeRateBps: BigInt(feeRateBps), side: p.side === 'BUY' ? 0 : 1, signatureType: 0,
  };
  const signature = await wc.signTypedData({
    account,
    domain: { name: 'Polymarket CTF Exchange', version: '1', chainId: POLYGON, verifyingContract: negRisk ? cfg.negRiskExchange : cfg.exchange },
    types: { Order: [
      { name: 'salt', type: 'uint256' }, { name: 'maker', type: 'address' }, { name: 'signer', type: 'address' },
      { name: 'taker', type: 'address' }, { name: 'tokenId', type: 'uint256' }, { name: 'makerAmount', type: 'uint256' },
      { name: 'takerAmount', type: 'uint256' }, { name: 'expiration', type: 'uint256' }, { name: 'nonce', type: 'uint256' },
      { name: 'feeRateBps', type: 'uint256' }, { name: 'side', type: 'uint8' }, { name: 'signatureType', type: 'uint8' },
    ] },
    primaryType: 'Order',
    message: order,
  });
  const body = JSON.stringify({
    order: {
      salt: Number(salt), maker: account, signer: account, taker: order.taker, tokenId: p.tokenId,
      makerAmount: makerAmount.toString(), takerAmount: takerAmount.toString(), expiration: '0', nonce: '0',
      feeRateBps: String(feeRateBps), side: p.side, signatureType: 0, signature,
    },
    owner: creds.apiKey,
    orderType: 'GTC',
  });
  const headers = { ...(await l2Headers(creds, 'POST', '/order', body)), 'Content-Type': 'application/json' };
  const r = await fetch(`${CLOB_API}/order`, { method: 'POST', headers, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.success === false) throw new Error(j.errorMsg || j.error || `Order rejected (${r.status})`);
  return j as { orderID?: string; status?: string };
}

export async function openOrders() {
  const creds = await polyLogin();
  const path = '/data/orders';
  const r = await fetch(`${CLOB_API}${path}`, { headers: await l2Headers(creds, 'GET', path) });
  const j = await r.json().catch(() => ({}));
  return (j.data || j || []) as Array<{ id: string; side: string; price: string; original_size: string; size_matched: string; asset_id: string; status: string }>;
}

export async function cancelOrder(orderID: string) {
  const creds = await polyLogin();
  const body = JSON.stringify({ orderID });
  const r = await fetch(`${CLOB_API}/order`, { method: 'DELETE', headers: { ...(await l2Headers(creds, 'DELETE', '/order', body)), 'Content-Type': 'application/json' }, body });
  if (!r.ok) throw new Error(`Cancel failed (${r.status})`);
}
