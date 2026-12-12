import { useEffect, useState } from 'react';
import { formatUnits } from 'viem';
import { cancelOrder, checkGeoblock, collateralBalance, marketParams, openOrders, placeLimitOrder, polyApprove, polyLogin } from '../lib/polyTrade';
import type { PolymarketMarket } from '../types';

interface Props { market: PolymarketMarket | null; evmAddress: string | null }

export function PolyTradePanel({ market, evmAddress }: Props) {
  const [geo, setGeo] = useState<{ blocked: boolean; country?: string; reason?: string } | null>(null);
  const [outcome, setOutcome] = useState(0);
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [price, setPrice] = useState('0.50');
  const [size, setSize] = useState('10');
  const [bal, setBal] = useState<bigint | null>(null);
  const [orders, setOrders] = useState<Awaited<ReturnType<typeof openOrders>>>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => { checkGeoblock().then(setGeo); }, []);
  useEffect(() => {
    const p = market?.outcomePrices?.[outcome];
    if (typeof p === 'number' && p > 0) setPrice(p.toFixed(2));
  }, [market, outcome]);

  const tokenId = market?.clobTokenIds?.[outcome];
  const run = async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label); setMsg(null);
    try { const t = await fn(); setMsg({ ok: true, text: t || `${label} done` }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message.split('\n')[0] : `${label} failed` }); }
    finally { setBusy(null); }
  };
  const refresh = async () => { setBal(await collateralBalance()); setOrders(await openOrders()); };

  if (!geo) return <section className="panel panel-pad">Checking your region…</section>;
  if (geo.blocked) {
    return (
      <section className="panel panel-pad stack">
        <div className="label">Live Polymarket trading</div>
        <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Not available in your region</h2>
        <p className="muted" style={{ margin: 0 }}>{geo.reason || `Polymarket does not allow trading from ${geo.country || 'your location'}.`} Research tools above still work. US users can use Polymarket's own regulated US app.</p>
      </section>
    );
  }

  return (
    <section className="panel panel-pad stack">
      <div className="label">Live Polymarket trading · signed by your wallet</div>
      <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.1rem' }}>{market ? market.question : 'Pick a market above'}</h2>
      <p className="muted" style={{ margin: 0 }}>Orders are signed by your own wallet on Polygon and sent to Polymarket's order book. Your API key lives only in this browser tab's session.</p>
      {!evmAddress && <p className="muted">Connect an EVM wallet to trade.</p>}
      {evmAddress && market && tokenId && (
        <>
          <div className="row">
            {(market.outcomes || ['Yes', 'No']).map((o, i) => (
              <button key={o} className={`btn ${outcome === i ? 'btn-primary' : ''}`} onClick={() => setOutcome(i)}>{o} {market.outcomePrices?.[i] !== undefined ? `· ${(market.outcomePrices![i] * 100).toFixed(1)}¢` : ''}</button>
            ))}
          </div>
          <div className="row">
            <select className="input" value={side} onChange={(e) => setSide(e.target.value as 'BUY' | 'SELL')}><option>BUY</option><option>SELL</option></select>
            <label className="muted">Price <input className="input mono" style={{ width: 80 }} value={price} onChange={(e) => setPrice(e.target.value)} /></label>
            <label className="muted">Shares <input className="input mono" style={{ width: 90 }} value={size} onChange={(e) => setSize(e.target.value)} /></label>
            <span className="mono muted">≈ ${(parseFloat(price) * parseFloat(size) || 0).toFixed(2)}</span>
          </div>
          <div className="row">
            <button className="btn" disabled={!!busy} onClick={() => run('Login', async () => { await polyLogin(); await refresh(); return 'Signed in to Polymarket'; })}>1 · Sign in</button>
            <button className="btn" disabled={!!busy} onClick={() => run('Approve', async () => { const m = await marketParams(tokenId); await polyApprove(m.negRisk); return 'Approvals set'; })}>2 · Approve (one-time)</button>
            <button className="btn btn-primary" disabled={!!busy} onClick={() => run('Order', async () => { const r = await placeLimitOrder({ tokenId, side, price: parseFloat(price), size: parseFloat(size) }); await refresh(); return `Order ${r.status || 'placed'} ${r.orderID ? r.orderID.slice(0, 10) + '…' : ''}`; })}>{busy === 'Order' ? 'Confirm in wallet…' : '3 · Place order'}</button>
          </div>
          {bal !== null && <div className="mono muted">Polymarket collateral in wallet: ${Number(formatUnits(bal, 6)).toFixed(2)}</div>}
          {orders.length > 0 && (
            <div className="stack">
              <div className="label">Open orders</div>
              {orders.map((o) => (
                <div key={o.id} className="row mono" style={{ justifyContent: 'space-between' }}>
                  <span>{o.side} {o.original_size} @ {o.price} · filled {o.size_matched}</span>
                  <button className="btn" disabled={!!busy} onClick={() => run('Cancel', async () => { await cancelOrder(o.id); await refresh(); return 'Order cancelled'; })}>Cancel</button>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {msg && <div className="mono" style={{ color: msg.ok ? 'var(--green, #3ad29f)' : 'var(--red, #ff6b6b)' }}>{msg.text}</div>}
    </section>
  );
}
