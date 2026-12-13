import {
  createPublicClient,
  createWalletClient,
  custom,
  http,
  type Chain,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { arbitrum, base, mainnet, polygon } from 'viem/chains';

export const EVM_CHAINS: Record<number, { chain: Chain; kyber: string; label: string; native: string }> = {
  1: { chain: mainnet, kyber: 'ethereum', label: 'Ethereum', native: 'ETH' },
  8453: { chain: base, kyber: 'base', label: 'Base', native: 'ETH' },
  137: { chain: polygon, kyber: 'polygon', label: 'Polygon', native: 'POL' },
  42161: { chain: arbitrum, kyber: 'arbitrum', label: 'Arbitrum', native: 'ETH' },
};

export const NATIVE = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE' as const;

export function provider() {
  if (!window.ethereum) throw new Error('No EVM wallet found. Install MetaMask or Rabby.');
  return window.ethereum;
}

export async function currentChainId(): Promise<number> {
  return parseInt((await provider().request({ method: 'eth_chainId' })) as string, 16);
}

export async function switchChain(id: number): Promise<void> {
  const cfg = EVM_CHAINS[id];
  if (!cfg) throw new Error('Unsupported chain');
  try {
    await provider().request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x' + id.toString(16) }] });
  } catch (e) {
    const code = (e as { code?: number }).code;
    if (code !== 4902) throw e;
    const c = cfg.chain;
    await provider().request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId: '0x' + id.toString(16),
        chainName: c.name,
        nativeCurrency: c.nativeCurrency,
        rpcUrls: c.rpcUrls.default.http,
        blockExplorerUrls: c.blockExplorers ? [c.blockExplorers.default.url] : [],
      }],
    });
  }
}

export async function wallet(id: number): Promise<{ wc: WalletClient; pc: PublicClient; account: `0x${string}` }> {
  const cfg = EVM_CHAINS[id];
  if (!cfg) throw new Error('Unsupported chain');
  if ((await currentChainId()) !== id) await switchChain(id);
  const [account] = (await provider().request({ method: 'eth_requestAccounts' })) as `0x${string}`[];
  const wc = createWalletClient({ account, chain: cfg.chain, transport: custom(provider()) });
  // Reads go through the user's wallet provider so no third-party RPC key is needed.
  const pc = createPublicClient({ chain: cfg.chain, transport: custom(provider()) }) as PublicClient;
  return { wc, pc, account };
}

export function readClient(id: number): PublicClient {
  const cfg = EVM_CHAINS[id];
  if (!cfg) throw new Error('Unsupported chain');
  return createPublicClient({ chain: cfg.chain, transport: http(undefined, { timeout: 12000, retryCount: 0 }) }) as PublicClient;
}

export async function assertWalletContext(id: number, account: string) {
  const accounts = await provider().request({ method: 'eth_accounts' }) as string[];
  if ((await currentChainId()) !== id || accounts[0]?.toLowerCase() !== account.toLowerCase()) {
    throw new Error('Wallet account or network changed. Review again before signing.');
  }
}

export const ERC20_ABI = [
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'a', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
  { type: 'function', name: 'symbol', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'allowance', stateMutability: 'view', inputs: [{ name: 'o', type: 'address' }, { name: 's', type: 'address' }], outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'approve', stateMutability: 'nonpayable', inputs: [{ name: 's', type: 'address' }, { name: 'v', type: 'uint256' }], outputs: [{ type: 'bool' }] },
] as const;

/** Approve exactly `amount` (never unlimited) if current allowance is short. */
export async function ensureAllowance(id: number, token: `0x${string}`, spender: `0x${string}`, amount: bigint) {
  const { wc, pc, account } = await wallet(id);
  const cur = (await pc.readContract({ address: token, abi: ERC20_ABI, functionName: 'allowance', args: [account, spender] })) as bigint;
  if (cur >= amount) return;
  await assertWalletContext(id, account);
  const hash = await wc.writeContract({ account, chain: EVM_CHAINS[id].chain, address: token, abi: ERC20_ABI, functionName: 'approve', args: [spender, amount] });
  const receipt = await pc.waitForTransactionReceipt({ hash, timeout: 120000 });
  if (receipt.status !== 'success') throw new Error('Token approval reverted');
}

export function explorerTx(id: number, hash: string) {
  const b = EVM_CHAINS[id]?.chain.blockExplorers?.default.url;
  return b ? `${b}/tx/${hash}` : hash;
}
