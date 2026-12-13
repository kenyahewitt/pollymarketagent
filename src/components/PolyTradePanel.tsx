import { POLY_TRADING_HOLD } from '../lib/polyTrade';
import type { PolymarketMarket } from '../types';

export function PolyTradePanel(_props: { market: PolymarketMarket | null; evmAddress: string | null }) {
  return (
    <section className="panel panel-pad stack">
      <div className="label">Polymarket · research available</div>
      <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Trade through the official venue</h2>
      <p className="muted" style={{ margin: 0 }}>{POLY_TRADING_HOLD}</p>
      <a href="https://polymarket.com" target="_blank" rel="noopener noreferrer">Open Polymarket</a>
    </section>
  );
}
