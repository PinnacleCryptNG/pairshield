import { LAMPORTS_PER_SOL } from '@solana/web3.js';
import type { Connection, PublicKey } from '@solana/web3.js';

export const DEVNET_FAUCET_URL = 'https://faucet.solana.com';

/**
 * One-click devnet SOL for testers. Requests 1 SOL from the cluster airdrop and waits for
 * confirmation. Public devnet airdrops are rate-limited, so failures return a clear next step.
 */
export async function requestDevnetSol(
  connection: Connection,
  owner: PublicKey,
  sol = 1
): Promise<string> {
  let signature: string;
  try {
    signature = await connection.requestAirdrop(owner, Math.round(sol * LAMPORTS_PER_SOL));
  } catch {
    throw new Error(`Faucet is rate-limited right now. Get devnet SOL at ${DEVNET_FAUCET_URL}, then retry.`);
  }
  const latest = await connection.getLatestBlockhash('confirmed');
  await connection.confirmTransaction(
    { signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
    'confirmed'
  );
  return signature;
}

export async function getSolBalance(connection: Connection, owner: PublicKey): Promise<number> {
  const lamports = await connection.getBalance(owner, 'confirmed');
  return lamports / LAMPORTS_PER_SOL;
}

export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}
