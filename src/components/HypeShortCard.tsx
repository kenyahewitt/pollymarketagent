import { HYPE_PAPER_SHORT } from '../lib/constants';
import { formatPct, formatUsd } from '../lib/signals';
import type { PaperHypeShortFill, PaperHypeShortPosition } from '../types';

interface Props {
  markUsd?: number;
  change24hPct?: number;
  funding?: number;
  lastTickAt?: number;
  lastError?: string;
  position: PaperHypeShortPosition | null;
  unrealizedPnlUsd?: number;
  fills: PaperHypeShortFill[];
  onOpen: () => void;
  onClose: () => void;
}

function pnlColor(n: number | undefined): string | undefined {
  if (n === undefined) return undefined;
  return n >= 0 ? 'var(--success)' : 'var(--danger)';
}

export function HypeShortCard({
  markUsd,
  change24hPct,
  funding,
  lastTickAt,
  lastError,
  position,
  unrealizedPnlUsd,
  fills,
  onOpen,
  onClose,
}: Props) {
  const notional = markUsd ? HYPE_PAPER_SHORT.qty * markUsd : undefined;
  const fundingHourPct = funding != null ? funding * 100 : null;

  return (
    <section className="panel panel-pad stack" id="hype-paper-short">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="label">Paper desk · Hyperliquid perp</div>
          <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.1rem' }}>Short HYPE</h2>
        </div>
        <div className="row">
          <span className="badge badge-paper">Paper only</span>
          {position ? (
            <span className="badge badge-short">● Short open</span>
          ) : (
            <span className="badge">Flat</span>
          )}
        </div>
      </div>

      <p className="muted" style={{ margin: 0 }}>
        One-shot paper short, separate from the MCCAT / CCAT / LOOPS mean-reversion sniper.
        Size is fixed at {HYPE_PAPER_SHORT.qty} HYPE, 1x isolated paper margin, stop-loss{' '}
        {formatUsd(HYPE_PAPER_SHORT.stopLossUsd)} and take-profit{' '}
        {formatUsd(HYPE_PAPER_SHORT.takeProfitUsd)}. A price tick closes the position at those
        levels (or at the mark if it has already moved through). No live order is placed. No
        funds move.
      </p>

      <div className="grid-2">
        <div className="row">
          <div className="stat">
            <span className="label">Live HYPE mark</span>
            <span className="value mono">{markUsd ? formatUsd(markUsd) : '—'}</span>
            <span className="dim" style={{ fontSize: '0.75rem' }}>
              Hyperliquid info API · 24h {formatPct(change24hPct)}
              {fundingHourPct != null
                ? ` · funding ${fundingHourPct >= 0 ? '+' : ''}${fundingHourPct.toFixed(4)}%/h`
                : ''}
            </span>
          </div>
          <div className="stat">
            <span className="label">Live paper P&amp;L</span>
            <span className="value" style={{ color: pnlColor(unrealizedPnlUsd) }}>
              {position
                ? unrealizedPnlUsd === undefined
                  ? '—'
                  : `${unrealizedPnlUsd >= 0 ? '+' : ''}$${unrealizedPnlUsd.toFixed(2)}`
                : '$0.00'}
            </span>
            <span className="dim" style={{ fontSize: '0.75rem' }}>
              {position
                ? `Unrealized on ${position.qty} short @ ${formatUsd(position.entryUsd)}`
                : 'No open paper short'}
            </span>
          </div>
        </div>
        <div className="row">
          {!position ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpen}
              disabled={!markUsd}
            >
              Short HYPE (paper)
            </button>
          ) : (
            <button type="button" className="btn btn-danger" onClick={onClose}>
              Close paper short
            </button>
          )}
        </div>
      </div>

      <div className="grid-2">
        <div className="stat">
          <span className="label">Order</span>
          <span className="mono" style={{ fontSize: '0.9rem' }}>
            {HYPE_PAPER_SHORT.qty} HYPE · ~{notional ? formatUsd(notional) : '$2.63'} notional ·{' '}
            {HYPE_PAPER_SHORT.leverage}x isolated
          </span>
        </div>
        <div className="stat">
          <span className="label">Stops</span>
          <span className="mono" style={{ fontSize: '0.9rem' }}>
            SL {formatUsd(HYPE_PAPER_SHORT.stopLossUsd)} · TP{' '}
            {formatUsd(HYPE_PAPER_SHORT.takeProfitUsd)}
          </span>
        </div>
      </div>

      {position && (
        <div className="alert alert-info">
          Paper short open: {position.qty} HYPE @ {formatUsd(position.entryUsd)} · margin{' '}
          {formatUsd(position.marginUsd)} (1x isolated) · SL {formatUsd(position.stopLossUsd)} · TP{' '}
          {formatUsd(position.takeProfitUsd)}. Mode: paper.
        </div>
      )}
      {lastError && <div className="alert alert-warn">{lastError}</div>}

      {fills.length > 0 && (
        <div className="table-wrap" style={{ maxHeight: 220 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Time</th>
                <th>Side</th>
                <th>Reason</th>
                <th>Qty</th>
                <th>Price</th>
                <th>P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {fills.slice(0, 20).map((f) => (
                <tr key={f.id}>
                  <td className="mono">{new Date(f.timestamp).toLocaleTimeString()}</td>
                  <td>
                    <span className={`badge badge-${f.side}`}>{f.side}</span>
                  </td>
                  <td>{f.reason}</td>
                  <td className="mono">{f.qty}</td>
                  <td>{formatUsd(f.priceUsd)}</td>
                  <td style={{ color: pnlColor(f.pnlUsd) }}>
                    {f.pnlUsd === undefined ? '—' : `$${f.pnlUsd.toFixed(2)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lastTickAt && (
        <p className="dim" style={{ margin: 0, fontSize: '0.75rem', textAlign: 'right' }}>
          Last mark tick: {new Date(lastTickAt).toLocaleTimeString()}
        </p>
      )}
    </section>
  );
}
