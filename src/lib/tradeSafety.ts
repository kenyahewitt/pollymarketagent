/** Exact decimal conversion: never round a user-entered spending amount. */
export function atomicAmount(value: string, decimals: number): bigint {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36 || !/^\d+(\.\d+)?$/.test(value)) {
    throw new Error('Enter a positive decimal amount');
  }
  const [whole, fraction = ''] = value.split('.');
  if (fraction.length > decimals) throw new Error(`Use at most ${decimals} decimal places`);
  const amount = BigInt(whole + fraction.padEnd(decimals, '0'));
  if (amount <= 0n) throw new Error('Enter an amount greater than zero');
  return amount;
}

export function assertFreshQuote(quoted: string | null, current: string, expiresAt: number) {
  if (quoted !== current || Date.now() >= expiresAt) throw new Error('Quote changed or expired. Get a new quote.');
}

export async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}) {
  return fetch(input, { ...init, signal: AbortSignal.timeout(12000) });
}
