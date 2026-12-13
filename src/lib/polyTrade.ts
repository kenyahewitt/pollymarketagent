import { fetchWithTimeout } from './tradeSafety.ts';

// The supplied implementation signed retired V1 orders and approved V1 contracts.
// Fail closed until a separately validated CLOB V2 integration replaces it.
export const POLY_TRADING_HOLD = 'In-app Polymarket orders are unavailable: the supplied integration uses retired V1 contracts. Use Polymarket directly; research remains available here.';

export async function checkGeoblock(): Promise<{ blocked: boolean; country?: string; reason?: string }> {
  try {
    const r = await fetchWithTimeout('https://polymarket.com/api/geoblock', { cache: 'no-store' });
    if (!r.ok) return { blocked: true, reason: `Region check failed (${r.status})` };
    const j = await r.json();
    if (typeof j?.blocked !== 'boolean') return { blocked: true, reason: 'Region check returned an invalid response.' };
    return { blocked: j.blocked, country: typeof j.country === 'string' ? j.country : undefined };
  } catch {
    return { blocked: true, reason: 'Region check unavailable — trading disabled.' };
  }
}

// Fail closed at the library boundary too. No API credentials or signatures.
export async function polyLogin(): Promise<never> { throw new Error(POLY_TRADING_HOLD); }
export async function polyApprove(_negRisk: boolean): Promise<never> { throw new Error(POLY_TRADING_HOLD); }
export async function collateralBalance(): Promise<never> { throw new Error(POLY_TRADING_HOLD); }
export async function marketParams(_tokenId: string): Promise<never> { throw new Error(POLY_TRADING_HOLD); }
export async function placeLimitOrder(_p: unknown): Promise<never> { throw new Error(POLY_TRADING_HOLD); }
export async function openOrders(): Promise<never> { throw new Error(POLY_TRADING_HOLD); }
export async function cancelOrder(_id: string): Promise<never> { throw new Error(POLY_TRADING_HOLD); }
