import { useEffect, useState } from 'react';
import { formatUnits } from 'viem';
import { loadConfig } from '../lib/config';
import { EVM_CHAINS, NATIVE, explorerTx } from '../lib/evm';
import { executeEvm, quoteEvm, type EvmQuote } from '../lib/kyber';
import { USDC_SOL, WSOL, executeSol, quoteSol, solTokenDecimals, type SolQuote } from '../lib/jupiter';
import { tokenMeta } from '../lib/vault';
import { assertFreshQuote, atomicAmount } from '../lib/tradeSafety';

interface Props { evmAddress: string | null; solanaAddress: string | null }

export function SwapPanel({ evmAddress, solanaAddress }: Props) {
  const [net, setNet] = useState<'solana' | number>('solana');
  const [tin, setTin] = useState(WSOL);
  const [tout, setTout] = useState(USDC_SOL);
  const [amt, setAmt] = useState('0.1');
  const [slip, setSlip] = useState(100);
  const [solQ, setSolQ] = useState<SolQuote | null>(null);
  const [evmQ, setEvmQ] = useState<EvmQuote | null>(null);
  const [outDec, setOutDec] = useState(6);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const [feeBps, setFeeBps] = useState(0);
  const [quoteIdentity, setQuoteIdentity] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState(0);
  const identity = JSON.stringify([net, tin, tout, amt, slip, evmAddress, solanaAddress]);

  useEffect(() => {
    setSolQ(null); setEvmQ(null); setQuoteIdentity(null);
  }, [identity]);
  useEffect(() => {
    if (!expiresAt) return;
    const timer = setTimeout(() => { setSolQ(null); setEvmQ(null); setQuoteIdentity(null); }, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [expiresAt]);

  useEffect(() => { loadConfig().then((c) => setFeeBps((c.feeReceiverEvm || c.feeReceiverSolana) ? c.platformFeeBps : 0)).catch(() => {}); }, []);
  useEffect(() => {
    setSolQ(null); setEvmQ(null); setMsg(null);
    if (net === 'solana') { setTin(WSOL); setTout(USDC_SOL); setAmt('0.1'); }
    else { setTin(NATIVE); setTout(''); setAmt('0.01'); }
  }, [net]);

  const isSol = net === 'solana';
  const connected = isSol ? !!solanaAddress : !!evmAddress;

  const quote = async () => {
    setBusy('quote'); setMsg(null); setSolQ(null); setEvmQ(null);
    try {
      if (isSol) {
        const [di, dout] = await Promise.all([solTokenDecimals(tin), solTokenDecimals(tout)]);
        const atomic = atomicAmount(amt, di).toString();
        setOutDec(dout);
        setSolQ(await quoteSol(tin, tout, atomic, slip));
      } else {
        const id = net as number;
        const inMeta = tin.toLowerCase() === NATIVE.toLowerCase() ? { decimals: 18 } : await tokenMeta(id, tin as `0x${string}`);
        const outMeta = tout.toLowerCase() === NATIVE.toLowerCase() ? { decimals: 18 } : await tokenMeta(id, tout as `0x${string}`);
        setOutDec(outMeta.decimals);
        setEvmQ(await quoteEvm(id, tin, tout, amt, inMeta.decimals));
      }
      setQuoteIdentity(identity); setExpiresAt(Date.now() + 30000);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message.split('\n')[0] : 'Quote failed' }); }
    finally { setBusy(null); }
  };

  const execute = async () => {
    setBusy('swap'); setMsg(null);
    try {
      assertFreshQuote(quoteIdentity, identity, expiresAt);
      if (isSol && solQ && solanaAddress) {
        const sig = await executeSol(solQ, solanaAddress);
        setMsg({ ok: true, text: 'Swap sent', link: `https://solscan.io/tx/${sig}` });
      } else if (!isSol && evmQ) {
        const h = await executeEvm(evmQ, slip);
        setMsg({ ok: true, text: 'Swap confirmed', link: explorerTx(evmQ.chainId, h) });
      }
      setSolQ(null); setEvmQ(null);
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message.split('\n')[0] : 'Swap failed' }); }
    finally { setBusy(null); }
  };

  const out = solQ ? solQ.outAmount : evmQ ? evmQ.amountOut : null;
  const appliedFee = solQ?.feeBps ?? evmQ?.feeBps ?? 0;

  return (
    <section className="panel panel-pad stack">
      <div className="label">Live swap · signed by your wallet</div>
      <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.1rem' }}>Trade tokens</h2>
      <p className="muted" style={{ margin: 0 }}>
        Routes via Jupiter (Solana) and KyberSwap (EVM). You review and sign every trade in your own wallet. Configured platform fee: {(feeBps / 100).toFixed(2)}%. Quotes expire after 30 seconds.
      </p>
      <div className="row">
        <select aria-label="Swap network" disabled={!!busy} className="input" value={String(net)} onChange={(e) => setNet(e.target.value === 'solana' ? 'solana' : Number(e.target.value))}>
          <option value="solana">Solana</option>
          {Object.entries(EVM_CHAINS).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
        </select>
        <input aria-label="Swap amount" disabled={!!busy} className="input mono" style={{ width: 120 }} value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="Amount" />
        <label className="muted">Slippage <input disabled={!!busy} className="input mono" style={{ width: 70 }} type="number" min={10} max={1000} value={slip} onChange={(e) => setSlip(Math.max(10, Math.min(1000, Number(e.target.value) || 100)))} /> bps</label>
      </div>
      <input aria-label="Input token" disabled={!!busy} className="input mono" value={tin} onChange={(e) => setTin(e.target.value.trim())} placeholder={isSol ? 'Input mint' : `Input token (0xEeee… = ${EVM_CHAINS[net as number]?.native})`} />
      <input aria-label="Output token" disabled={!!busy} className="input mono" value={tout} onChange={(e) => setTout(e.target.value.trim())} placeholder={isSol ? 'Output mint' : 'Output token address'} />
      <div className="row">
        <button className="btn" disabled={!!busy || !tin || !tout || !amt} onClick={quote}>{busy === 'quote' ? 'Quoting…' : 'Get quote'}</button>
        <button className="btn btn-primary" disabled={!!busy || !out || !connected || quoteIdentity !== identity} onClick={execute}>{busy === 'swap' ? 'Confirm in wallet…' : connected ? 'Swap' : `Connect ${isSol ? 'Phantom' : 'EVM wallet'}`}</button>
      </div>
      {out && (
        <div className="mono">
          You receive ≈ {Number(formatUnits(BigInt(out), outDec)).toLocaleString(undefined, { maximumFractionDigits: 6 })}
          {solQ && ` · price impact ${Number(solQ.priceImpactPct).toFixed(2)}%`}
          {evmQ?.amountOutUsd && ` · ≈ $${Number(evmQ.amountOutUsd).toFixed(2)}`}
          {` · fee ${(appliedFee / 100).toFixed(2)}%`}
        </div>
      )}
      {msg && <div className="mono" style={{ color: msg.ok ? 'var(--green, #3ad29f)' : 'var(--red, #ff6b6b)' }}>{msg.text} {msg.link && <a href={msg.link} target="_blank" rel="noreferrer">view tx</a>}</div>}
    </section>
  );
}
