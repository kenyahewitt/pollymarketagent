import { useState } from 'react';
import { formatUsd } from '../lib/signals';

interface Props {
  paperBalance: number;
  onFundPaper: (amount: number) => void;
}

/** Paper-mode practice balance only. No real deposit addresses live here. */
export function AgentFundPanel({ paperBalance, onFundPaper }: Props) {
  const [amount, setAmount] = useState(100);
  return (
    <section className="panel panel-pad stack">
      <div className="label">Paper mode · practice money</div>
      <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.1rem' }}>Simulated balance</h2>
      <p className="muted" style={{ margin: 0 }}>
        The auto-sniper runs on simulated money only. Nothing here is real and nothing can be deposited.
        To trade real funds, use Live swap below. Every trade is signed by your own wallet.
      </p>
      <div className="row" style={{ alignItems: 'end' }}>
        <div><span className="label">Paper balance</span><div className="mono" style={{ fontSize: '1.3rem' }}>{formatUsd(paperBalance)}</div></div>
        <div><span className="label">Simulate fund ($)</span>
          <input className="input mono" type="number" min={1} value={amount} onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 0))} style={{ width: 110 }} />
        </div>
        <button type="button" className="btn btn-success" onClick={() => onFundPaper(amount)}>Add practice funds</button>
      </div>
    </section>
  );
}
