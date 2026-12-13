import { type Abi } from 'viem';
import { atomicAmount } from './tradeSafety';
import artifact from './vaultArtifact.json';
import { ERC20_ABI, EVM_CHAINS, ensureAllowance, readClient, wallet } from './evm';

export const VAULT_ABI = artifact.abi as Abi;
export const VAULT_BYTECODE = artifact.bytecode as `0x${string}`;
const ZERO = '0x0000000000000000000000000000000000000000' as const;

export async function tokenMeta(chainId: number, token: `0x${string}` | null) {
  if (!token) return { symbol: EVM_CHAINS[chainId].native, decimals: 18 };
  const pc = readClient(chainId);
  const [symbol, decimals] = await Promise.all([
    pc.readContract({ address: token, abi: ERC20_ABI, functionName: 'symbol' }) as Promise<string>,
    pc.readContract({ address: token, abi: ERC20_ABI, functionName: 'decimals' }) as Promise<number>,
  ]);
  return { symbol, decimals: Number(decimals) };
}

export async function vaultBalance(chainId: number, vault: `0x${string}`, user: `0x${string}`, token: `0x${string}` | null) {
  const pc = readClient(chainId);
  return (await pc.readContract({ address: vault, abi: VAULT_ABI, functionName: 'balanceOf', args: [user, token ?? ZERO] })) as bigint;
}

export async function walletBalance(chainId: number, user: `0x${string}`, token: `0x${string}` | null) {
  const pc = readClient(chainId);
  if (!token) return pc.getBalance({ address: user });
  return (await pc.readContract({ address: token, abi: ERC20_ABI, functionName: 'balanceOf', args: [user] })) as bigint;
}

export async function vaultDeposit(chainId: number, vault: `0x${string}`, token: `0x${string}` | null, amount: string, decimals: number) {
  const { wc, pc, account } = await wallet(chainId);
  const value = atomicAmount(amount, decimals);
  if (value <= 0n) throw new Error('Enter an amount');
  let hash: `0x${string}`;
  if (!token) {
    hash = await wc.writeContract({ account, chain: EVM_CHAINS[chainId].chain, address: vault, abi: VAULT_ABI, functionName: 'depositNative', value });
  } else {
    await ensureAllowance(chainId, token, vault, value);
    hash = await wc.writeContract({ account, chain: EVM_CHAINS[chainId].chain, address: vault, abi: VAULT_ABI, functionName: 'deposit', args: [token, value] });
  }
  const r = await pc.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error('Deposit reverted');
  return hash;
}

export async function vaultWithdraw(chainId: number, vault: `0x${string}`, token: `0x${string}` | null, amount: string | 'all', decimals: number) {
  const { wc, pc, account } = await wallet(chainId);
  const chain = EVM_CHAINS[chainId].chain;
  const hash = amount === 'all'
    ? await wc.writeContract({ account, chain, address: vault, abi: VAULT_ABI, functionName: 'withdrawAll', args: [token ?? ZERO] })
    : await wc.writeContract({ account, chain, address: vault, abi: VAULT_ABI, functionName: 'withdraw', args: [token ?? ZERO, atomicAmount(amount, decimals)] });
  const r = await pc.waitForTransactionReceipt({ hash });
  if (r.status !== 'success') throw new Error('Withdraw reverted');
  return hash;
}

/** Owner tool: deploy the (ownerless) vault from the connected wallet. */
export async function deployVault(chainId: number) {
  const { wc, pc, account } = await wallet(chainId);
  const hash = await wc.deployContract({ account, chain: EVM_CHAINS[chainId].chain, abi: VAULT_ABI, bytecode: VAULT_BYTECODE });
  const r = await pc.waitForTransactionReceipt({ hash });
  if (!r.contractAddress) throw new Error('Deploy failed');
  return r.contractAddress;
}
