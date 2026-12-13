import { useCallback, useEffect, useState } from 'react';
import { formatUnits } from 'viem';
import { isEvmAddr, loadConfig, type AppConfig } from '../lib/config';
import { EVM_CHAINS, explorerTx } from '../lib/evm';
import { deployVault, tokenMeta, vaultBalance, vaultDeposit, vaultWithdraw, walletBalance } from '../lib/vault';

interface Props { evmAddress: string | null; solanaAddress: string | null }

export function FundsPanel({ evmAddress, solanaAddress }: Props) {
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [chainId, setChainId] = useState(8453);
  const [tokenInput, setTokenInput] = useState('');
  const [meta, setMeta] = useState({ symbol: 'ETH', decimals: 18 });
  const [walBal, setWalBal] = useState<bigint | null>(null);
  const [vltBal, setVltBal] = useState<bigint | null>(null);
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; link?: string } | null>(null);
  const [showOwner, setShowOwner] = useState(false);

  useEffect(() => { loadConfig().then(setCfg).catch((e) => setMsg({ ok: false, text: String(e.message || e) })); }, []);

  const vault = cfg?.vaults?.[String(chainId)];
  const vaultLive = isEvmAddr(vault);
  const token = isEvmAddr(tokenInput) ? tokenInput : null;
  const validToken = !tokenInput || isEvmAddr(tokenInput);

  const refresh = useCallback(async () => {
    if (!evmAddress || !isEvmAddr(evmAddress)) return;
    setWalBal(null); setVltBal(null);
    if (!validToken) { setMsg({ ok: false, text: 'Enter a valid token address or leave it empty for the native coin.' }); return; }
    try {
      const m = await tokenMeta(chainId, token);
      setMeta(m);
      setWalBal(await walletBalance(chainId, evmAddress, token));
      setVltBal(vaultLive ? await vaultBalance(chainId, vault as `0x${string}`, evmAddress, token) : null);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Balance read failed — switch your wallet to ' + EVM_CHAINS[chainId].label });
    }
  }, [evmAddress, chainId, token, vaultLive, vault, validToken]);

  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (label: string, fn: () => Promise<string>) => {
    setBusy(label); setMsg(null);
    try {
      const hash = await fn();
      setMsg({ ok: true, text: `${label} confirmed`, link: explorerTx(chainId, hash) });
      await refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message.split('\n')[0] : `${label} failed` });
    } finally { setBusy(null); }
  };

  const f = (v: bigint | null) => (v === null ? '—' : Number(formatUnits(v, meta.decimals)).toLocaleString(undefined, { maximumFractionDigits: 6 }));

  return (
    <section className="panel panel-pad stack">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <div className="label">Deposit &amp; withdraw · non-custodial</div>
          <h2 style={{ margin: '0.2rem 0 0', fontSize: '1.1rem' }}>Your funds stay in your control</h2>
        </div>
        <span className="badge">You hold the keys</span>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        Your wallet is your account. Trades are signed by your own wallet. Optionally park funds in the
        PolyVault contract: only <b>your</b> wallet can withdraw them. There is no admin key, and nobody, including us, can move or freeze them.
      </p>

      {!evmAddress && <p className="muted">Connect an EVM wallet above to see balances and use the vault.</p>}
      {solanaAddress && <p className="muted mono" style={{ margin: 0 }}>Solana: funds stay in Phantom ({solanaAddress.slice(0, 4)}…{solanaAddress.slice(-4)}). Swap directly from your wallet below.</p>}

      {evmAddress && (
        <>
          <div className="row">
            <select aria-label="Vault network" disabled={!!busy} className="input" value={chainId} onChange={(e) => setChainId(Number(e.target.value))}>
              {Object.entries(EVM_CHAINS).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
            </select>
            <input aria-label="Vault token address" disabled={!!busy} className="input mono" placeholder={`Token address (empty = ${EVM_CHAINS[chainId].native})`} value={tokenInput} onChange={(e) => setTokenInput(e.target.value.trim())} style={{ flex: 1, minWidth: 220 }} />
          </div>
          <div className="grid-2">
            <div className="panel panel-pad"><div className="label">In your wallet</div><div className="mono" style={{ fontSize: '1.2rem' }}>{f(walBal)} {meta.symbol}</div></div>
            <div className="panel panel-pad"><div className="label">In your vault</div><div className="mono" style={{ fontSize: '1.2rem' }}>{vaultLive ? `${f(vltBal)} ${meta.symbol}` : 'Vault not deployed on this chain'}</div></div>
          </div>
          {vaultLive ? (
            <div className="row">
              <input aria-label="Vault amount" disabled={!!busy} className="input mono" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 160 }} />
              <button className="btn btn-primary" disabled={!!busy || !amount || !validToken} onClick={() => run('Deposit', () => vaultDeposit(chainId, vault as `0x${string}`, token, amount, meta.decimals))}>{busy === 'Deposit' ? 'Confirm in wallet…' : 'Deposit'}</button>
              <button className="btn" disabled={!!busy || !amount || !validToken} onClick={() => run('Withdraw', () => vaultWithdraw(chainId, vault as `0x${string}`, token, amount, meta.decimals))}>{busy === 'Withdraw' ? 'Confirm in wallet…' : 'Withdraw'}</button>
              <button className="btn" disabled={!!busy || !vltBal || !validToken} onClick={() => run('Withdraw all', () => vaultWithdraw(chainId, vault as `0x${string}`, token, 'all', meta.decimals))}>Withdraw all</button>
            </div>
          ) : (
            <p className="muted" style={{ margin: 0 }}>The vault is optional. You can trade straight from your wallet without depositing anything.</p>
          )}
          <p className="muted" style={{ margin: 0, fontSize: '0.8rem' }}>PolyVault is unaudited. Only deposit amounts you can afford to lose until it has an independent audit.</p>
        </>
      )}

      {msg && <div className="mono" style={{ color: msg.ok ? 'var(--green, #3ad29f)' : 'var(--red, #ff6b6b)' }}>{msg.text} {msg.link && <a href={msg.link} target="_blank" rel="noreferrer">view tx</a>}</div>}

      <details open={showOwner} onToggle={(e) => setShowOwner((e.target as HTMLDetailsElement).open)}>
        <summary className="muted" style={{ cursor: 'pointer' }}>Site owner: deploy the vault</summary>
        <p className="muted">Deploys PolyVault from your connected wallet on {EVM_CHAINS[chainId].label}. The contract has no owner, so deploying gives you no control over user funds. Put the printed address into <code className="mono">config.json → vaults → {chainId}</code>.</p>
        <button className="btn" disabled={!!busy || !evmAddress} onClick={async () => {
          setBusy('Deploy vault'); setMsg(null);
          try { const address = await deployVault(chainId); setMsg({ ok: true, text: `Vault deployed at ${address}` }); }
          catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message.split('\n')[0] : 'Deployment failed' }); }
          finally { setBusy(null); }
        }}>Deploy PolyVault on {EVM_CHAINS[chainId].label}</button>
      </details>
    </section>
  );
}
