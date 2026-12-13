import test from 'node:test';
import assert from 'node:assert/strict';
import { atomicAmount, assertFreshQuote } from '../src/lib/tradeSafety.ts';
import { checkGeoblock, polyLogin, polyApprove, collateralBalance, marketParams, placeLimitOrder, openOrders, cancelOrder } from '../src/lib/polyTrade.ts';

test('spending amounts preserve exact atomic units, reject rounding and invalid values', () => {
  assert.equal(atomicAmount('0.000000001', 9), 1n);
  assert.equal(atomicAmount('9007199254740993.01', 6), 9007199254740993010000n);
  for (const input of ['0', '-1', '1e9', 'NaN', 'Infinity', '1.0000001']) {
    assert.throws(() => atomicAmount(input, 6));
  }
});

test('a quote cannot authorize a changed amount, account, network, or expired quote', () => {
  const current = JSON.stringify(['solana', 'mint-a', 'mint-b', '0.1', 'wallet-a']);
  assert.doesNotThrow(() => assertFreshQuote(current, current, Date.now() + 30000));
  for (const changed of [current.replace('0.1', '0.2'), current.replace('wallet-a', 'wallet-b'), current.replace('solana', 'base')]) {
    assert.throws(() => assertFreshQuote(current, changed, Date.now() + 30000));
  }
  assert.throws(() => assertFreshQuote(current, current, Date.now() - 1));
  assert.throws(() => assertFreshQuote(null, current, Date.now() + 30000));
});

test('region checks require an explicit boolean clearance and fail closed on errors', async () => {
  const original = globalThis.fetch;
  try {
    for (const payload of [{}, { blocked: 'false' }, { blocked: true }]) {
      globalThis.fetch = async () => Response.json(payload);
      assert.equal((await checkGeoblock()).blocked, true);
    }
    globalThis.fetch = async () => Response.json({ blocked: false, country: 'GB' });
    assert.equal((await checkGeoblock()).blocked, false);
    globalThis.fetch = async () => new Response('', { status: 403 });
    assert.equal((await checkGeoblock()).blocked, true);
    globalThis.fetch = async () => { throw new Error('timeout'); };
    assert.equal((await checkGeoblock()).blocked, true);
  } finally { globalThis.fetch = original; }
});

test('retired Polymarket V1 paths cannot request credentials, approvals, signatures or orders', async () => {
  for (const call of [() => polyLogin(), () => polyApprove(false), () => collateralBalance(), () => marketParams('1'), () => placeLimitOrder({}), () => openOrders(), () => cancelOrder('1')]) {
    await assert.rejects(call, /retired V1 contracts/);
  }
});
