import { fetchWithTimeout } from './tradeSafety';

export interface PolyContracts {
  collateral: `0x${string}`;
  collateralSymbol: string;
  exchange: `0x${string}`;
  negRiskExchange: `0x${string}`;
  negRiskAdapter: `0x${string}`;
  ctf: `0x${string}`;
}
export interface AppConfig {
  platformFeeBps: number;
  feeReceiverEvm: string;
  feeReceiverSolana: string;
  vaults: Record<string, string>;
  polymarket: PolyContracts;
}

let cached: AppConfig | null = null;

export async function loadConfig(): Promise<AppConfig> {
  if (cached) return cached;
  const res = await fetchWithTimeout('/config.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('config.json missing');
  const c = (await res.json()) as AppConfig;
  // Hard cap the platform fee at 1% so a typo can never overcharge users.
  c.platformFeeBps = Math.max(0, Math.min(100, Math.floor(Number(c.platformFeeBps) || 0)));
  cached = c;
  return c;
}

export const isEvmAddr = (a: string | undefined | null): a is `0x${string}` =>
  !!a && /^0x[0-9a-fA-F]{40}$/.test(a);
