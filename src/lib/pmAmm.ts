import { Buffer } from 'buffer';
import {
  Connection,
  Keypair, PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';

/**
 * PREDICT pm-AMM (Anchor) integration.
 * Program, account layouts and discriminators come from the program's published IDL
 * (app/src/idl/pm_amm.json in github.com/EwanSpark/pmAMM).
 *
 * Important: `create_market` and `initialize_pool` take a caller-supplied market account,
 * so market addresses are NOT derivable from the registry count. Markets are discovered by
 * scanning program accounts with the Market discriminator. Pools ARE PDAs of the market.
 */

export const PM_AMM_PROGRAM_ID = new PublicKey(
  import.meta.env.VITE_PM_AMM_PROGRAM_ID || 'EvWE8LGzzyZRDASKLnLBy9qZRuL8iaJYiPf2mRZh75yV'
);

/** USDG (Token-2022) collateral used by the devnet markets. */
export const USDG_MINT = new PublicKey('4F6PM96JJxngmHnZLBh9n58RH4aTVNWvDs2nuwrT5BP7');

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');

/** Index of buy_outcome_tokens inside the transaction built by buildMintCompleteSetTx. */
const BUY_IX_INDEX = 3;

const enc = new TextEncoder();
const dec = new TextDecoder();

const SEED_POOL = enc.encode('pool');

const DISC_MARKET = Uint8Array.from([219, 190, 213, 55, 0, 227, 198, 154]);
const DISC_POOL = Uint8Array.from([241, 154, 109, 4, 17, 177, 109, 188]);
const DISC_BUY_OUTCOME_TOKENS = Uint8Array.from([115, 202, 117, 135, 242, 211, 9, 175]);

/** pm-AMM program error codes from the IDL. */
const PM_AMM_ERRORS: Record<number, string> = {
  6000: 'MathOverflow',
  6001: 'InvalidInput',
  6002: 'Unauthorized',
  6003: 'MarketExpired (market has already expired)',
  6004: 'InsufficientCollateral',
  6005: 'UnsupportedTokenExtension (e.g. TransferHook on the collateral mint)',
  6006: 'VaultCommitPhaseEnded',
  6007: 'VaultCommitPhaseActive',
  6008: 'VaultNotLaunchable',
  6009: 'VaultAlreadyLaunched',
  6010: 'VaultNotRefundable',
  6011: 'CommitBelowMinimum',
  6012: 'AlreadyProcessed',
  6013: 'LpLockedUntilResolution',
  6014: 'NewtonDidNotConverge',
  6015: 'InvariantViolation',
  6016: 'MarketAlreadyResolved',
  6017: 'MarketNotResolved',
  6018: 'MarketNotExpired',
  6019: 'SwapAmountTooSmall',
  6020: 'SlippageExceeded',
  6021: 'InsufficientLiquidity',
  6022: 'InvalidFee',
  6023: 'PoolAlreadyInitialized',
  6024: 'ZeroAmount',
  6025: 'InvalidResolutionTime',
};

/** Public, read-only shape the UI consumes. */
export interface PmMarket {
  pubkey: string;
  pool: string;
  marketId: number;
  title: string;
  resolutionTime: number;
  resolved: boolean;
  expired: boolean;
  yesMint: string;
  noMint: string;
  collateralMint: string;
  collateralReserve: string;
  totalCollateralUsdc: number;
  liquidityL: number;
  impliedYes: number | null;
}

// ---------- byte helpers ----------

function u64le(n: bigint): Uint8Array {
  const out = new Uint8Array(8);
  new DataView(out.buffer).setBigUint64(0, n, true);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function view(data: Uint8Array): DataView {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

function hasDisc(data: Uint8Array, disc: Uint8Array): boolean {
  if (data.length < 8) return false;
  for (let i = 0; i < 8; i++) if (data[i] !== disc[i]) return false;
  return true;
}

function readPubkey(data: Uint8Array, off: number): PublicKey {
  return new PublicKey(data.slice(off, off + 32));
}

/** Base58 encoder for memcmp filters (avoids adding a direct bs58 dependency). */
const B58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes: Uint8Array): string {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  let num = 0n;
  for (const b of bytes) num = num * 256n + BigInt(b);
  let out = '';
  while (num > 0n) {
    out = B58_ALPHABET[Number(num % 58n)] + out;
    num /= 58n;
  }
  return '1'.repeat(zeros) + out;
}

// ---------- PDAs ----------

/** Pools are PDAs of their market: seeds ["pool", market]. */
export function findPoolPda(market: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync([SEED_POOL, market.toBytes()], PM_AMM_PROGRAM_ID)[0];
}

// ---------- math ----------

/** Abramowitz & Stegun 26.2.17 standard normal CDF (abs error < 7.5e-8). */
export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp((-z * z) / 2);
  const prob =
    d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - prob : prob;
}

/**
 * Implied YES probability from pm-AMM reserves, per the program's compute_price:
 * P = Φ((y − x) / L), where x = YES reserve, y = NO reserve. Reserves are token
 * atoms (6 decimals) and are rescaled by 1e6 to match the on-chain scaled L.
 */
export function yesProbabilityFromReserves(
  yesAtoms: bigint,
  noAtoms: bigint,
  liquidityL: number
): number | null {
  if (liquidityL <= 0) return null;
  const diffScaled = Number(noAtoms - yesAtoms) * 1e6; // atoms -> SCALE (1e12) units
  const z = diffScaled / liquidityL;
  return Math.min(0.99, Math.max(0.01, normalCdf(z)));
}

// ---------- account decoding (offsets verified against the IDL) ----------

function decodeMarket(data: Uint8Array) {
  const v = view(data);
  const titleLenOffset = 155;
  const titleLen = v.getUint32(titleLenOffset, true);
  const titleBytes = data.slice(titleLenOffset + 4, titleLenOffset + 4 + titleLen);
  return {
    authority: readPubkey(data, 8),
    yesMint: readPubkey(data, 40),
    noMint: readPubkey(data, 72),
    collateralMint: readPubkey(data, 104),
    resolutionTime: Number(v.getBigInt64(136, true)),
    resolved: data[144] === 1,
    marketId: v.getBigUint64(147, true),
    title: dec.decode(titleBytes),
  };
}

function decodePool(data: Uint8Array) {
  const v = view(data);
  const liquidityLo = v.getBigUint64(168, true);
  const liquidityHi = v.getBigUint64(176, true);
  const liquidityParam = (liquidityHi << 64n) | liquidityLo;
  return {
    yesReserve: readPubkey(data, 40),
    noReserve: readPubkey(data, 72),
    collateralReserve: readPubkey(data, 104),
    liquidityParam,
    totalCollateral: v.getBigUint64(217, true),
  };
}

/** SPL token account amount lives at byte 64 for both Token and Token-2022 accounts. */
function tokenAmount(data: Uint8Array): bigint {
  return view(data).getBigUint64(64, true);
}

// ---------- read path ----------

/** How many markets' pools and reserves are fetched per RPC round-trip while loading. */
const LOAD_BATCH = 8;

/**
 * Finds the newest pm-AMM markets and decodes them, open markets first, then closed.
 * `onProgress` is called after each batch with everything loaded so far, and once more
 * with done = true. Returns [] when the program has no markets yet. Throws if the RPC
 * call itself fails, so the UI can show "Devnet unreachable".
 */
export async function fetchPmMarkets(
  connection: Connection,
  limit = 24,
  onProgress?: (markets: PmMarket[], done: boolean) => void
): Promise<PmMarket[]> {
  const accounts = await connection.getProgramAccounts(PM_AMM_PROGRAM_ID, {
    filters: [{ memcmp: { offset: 0, bytes: base58(DISC_MARKET) } }],
  });

  const decodedMarkets: (ReturnType<typeof decodeMarket> & { pda: PublicKey })[] = [];
  for (const { pubkey, account } of accounts) {
    if (!hasDisc(account.data, DISC_MARKET)) continue;
    try {
      decodedMarkets.push({ pda: pubkey, ...decodeMarket(account.data) });
    } catch (err) {
      console.warn('Skipping undecodable pm-AMM market account', pubkey.toBase58(), err);
    }
  }

  const nowSec = Date.now() / 1000;
  const isOpen = (m: { resolved: boolean; resolutionTime: number }) =>
    !m.resolved && nowSec < m.resolutionTime;
  const isUsdg = (m: { collateralMint: PublicKey }) =>
    m.collateralMint.equals(USDG_MINT);

  // Open USDG markets first, before slicing to limit, so they are never cut off by non-USDG markets.
  decodedMarkets.sort((a, b) => {
    const aOpen = isOpen(a) ? 1 : 0;
    const bOpen = isOpen(b) ? 1 : 0;
    if (aOpen !== bOpen) return bOpen - aOpen;

    const aUsdg = isUsdg(a) ? 1 : 0;
    const bUsdg = isUsdg(b) ? 1 : 0;
    if (aUsdg !== bUsdg) return bUsdg - aUsdg;

    return a.marketId > b.marketId ? -1 : a.marketId < b.marketId ? 1 : 0;
  });
  const ordered = decodedMarkets.slice(0, limit);

  const result: PmMarket[] = [];
  if (ordered.length === 0) {
    onProgress?.([], true);
    return [];
  }

  for (let i = 0; i < ordered.length; i += LOAD_BATCH) {
    const batch = ordered.slice(i, i + LOAD_BATCH);
    const poolPdas = batch.map((m) => findPoolPda(m.pda));
    const poolAccounts = await connection.getMultipleAccountsInfo(poolPdas);
    const pools = poolAccounts.map((acc) =>
      acc && hasDisc(acc.data, DISC_POOL) ? decodePool(acc.data) : null
    );

    const reserveKeys: PublicKey[] = [];
    pools.forEach((p) => {
      if (p) reserveKeys.push(p.yesReserve, p.noReserve);
    });
    const reserveAccounts = reserveKeys.length
      ? await connection.getMultipleAccountsInfo(reserveKeys)
      : [];

    let reserveCursor = 0;
    batch.forEach((m, j) => {
      const pool = pools[j];
      let impliedYes: number | null = null;
      let liquidityL = 0;
      let totalCollateralUsdc = 0;
      let collateralReserve = m.collateralMint.toBase58();

      if (pool) {
        const yesAcc = reserveAccounts[reserveCursor];
        const noAcc = reserveAccounts[reserveCursor + 1];
        reserveCursor += 2;
        liquidityL = Number(pool.liquidityParam);
        totalCollateralUsdc = Number(pool.totalCollateral) / 1e6;
        collateralReserve = pool.collateralReserve.toBase58();
        if (yesAcc && noAcc) {
          impliedYes = yesProbabilityFromReserves(
            tokenAmount(yesAcc.data),
            tokenAmount(noAcc.data),
            liquidityL
          );
        }
      }

      result.push({
        pubkey: m.pda.toBase58(),
        pool: poolPdas[j].toBase58(),
        marketId: Number(m.marketId),
        title: m.title,
        resolutionTime: m.resolutionTime,
        resolved: m.resolved,
        expired: nowSec >= m.resolutionTime,
        yesMint: m.yesMint.toBase58(),
        noMint: m.noMint.toBase58(),
        collateralMint: m.collateralMint.toBase58(),
        collateralReserve,
        totalCollateralUsdc,
        liquidityL,
        impliedYes,
      });
    });

    onProgress?.([...result], i + LOAD_BATCH >= ordered.length);
  }

  return result;
}

// ---------- write path ----------

export interface PmIntentMemo {
  app: 'PairShield';
  venue: 'pm-AMM';
  market: string;
  stance: 'YES' | 'NO';
  usdc: number;
  perp: string;
  perpDir: 'LONG' | 'SHORT';
  leverage: number;
  perpMarginUsdc: number;
}

/** Turns a simulation error into a message that names the failing step and the real program error. */
function describeBuyError(err: unknown, logs: string[]): string {
  const json = JSON.stringify(err);
  let detail = json;
  const m = /"InstructionError":\[(\d+),\{"Custom":(\d+)\}\]/.exec(json);
  if (m) {
    const ix = Number(m[1]);
    const code = Number(m[2]);
    if (ix === BUY_IX_INDEX) {
      const name = PM_AMM_ERRORS[code];
      detail = name
        ? `buy_outcome_tokens failed with pm-AMM error ${name} (${code})`
        : `buy_outcome_tokens failed with custom error ${code}`;
      if (code === 1) detail += ' (token program: insufficient token balance)';
    } else {
      detail = `instruction ${ix} failed with custom error ${code}`;
    }
  }
  const tail = logs.filter((l) => /Program log:|failed|Error/i.test(l)).slice(-4).join(' | ');
  return tail ? `${detail}. Logs: ${tail}` : detail;
}

/**
 * Builds one atomic devnet transaction:
 *  1. idempotent ATA creation for the collateral (Token-2022 USDG), YES and NO (classic Token)
 *  2. pm-AMM `buy_outcome_tokens`: deposits collateral and mints YES + NO 1:1
 *  3. Memo recording the paired Phoenix perp intent so the pairing is verifiable on-chain
 *
 * Throws if the pm-AMM instruction would fail. There is no fallback transaction: a
 * returned Transaction is guaranteed to have simulated successfully.
 */
export async function buildMintCompleteSetTx(
  connection: Connection,
  user: PublicKey,
  market: PmMarket,
  usdcAmount: number,
  intent: PmIntentMemo
): Promise<Transaction> {
  console.log('pm-AMM selected market:', {
    title: market.title,
    pubkey: market.pubkey,
    collateralMint: market.collateralMint,
    resolved: market.resolved,
    expired: market.expired,
    usdcAmount,
  });

  if (market.resolved || market.expired) {
    throw new Error('This market has already expired or resolved. Pick an active market.');
  }

  const marketPk = new PublicKey(market.pubkey);
  const poolPk = new PublicKey(market.pool);
  const collateralMint = new PublicKey(market.collateralMint);
  const yesMint = new PublicKey(market.yesMint);
  const noMint = new PublicKey(market.noMint);
  const collateralReserve = new PublicKey(market.collateralReserve);

  const mintInfo = await connection.getAccountInfo(collateralMint);
  if (!mintInfo) throw new Error(`Collateral mint ${collateralMint.toBase58()} not found on this cluster.`);
  // SPL Mint layout: decimals is the byte at offset 44, for both Token and Token-2022 mints.
  const decimals = mintInfo.data[44];
  const collateralTokenProgram = mintInfo.owner.equals(TOKEN_2022_PROGRAM_ID)
    ? TOKEN_2022_PROGRAM_ID
    : TOKEN_PROGRAM_ID;

  const amountAtoms = BigInt(Math.round(usdcAmount * 10 ** decimals));
  if (amountAtoms <= 0n) throw new Error('Amount must be greater than zero.');

  // The user's collateral ATA must be derived with the collateral mint's own token program.
  const userCollateral = getAssociatedTokenAddressSync(
    collateralMint,
    user,
    false,
    collateralTokenProgram
  );
  const userYes = getAssociatedTokenAddressSync(yesMint, user, false, TOKEN_PROGRAM_ID);
  const userNo = getAssociatedTokenAddressSync(noMint, user, false, TOKEN_PROGRAM_ID);

  // Check the balance up front so a shortfall gives a clear message instead of a program error.
  const collateralAtoms = await readTokenAtoms(connection, userCollateral);
  if (collateralAtoms < amountAtoms) {
    const have = Number(collateralAtoms) / 10 ** decimals;
    if (collateralMint.equals(USDG_MINT)) {
      throw new Error(
        `Not enough USDG in your wallet: have ${have.toFixed(2)}, need ${usdcAmount.toFixed(2)}.`
      );
    }
    throw new Error(
      `This market uses collateral ${collateralMint.toBase58()}, not USDG. ` +
        `Your wallet holds ${have.toFixed(2)} of it, need ${usdcAmount.toFixed(2)}. ` +
        `Select a market whose collateral is USDG (${USDG_MINT.toBase58()}).`
    );
  }

  const tx = new Transaction();

  // Instructions 0..2: ATAs (idempotent, so repeat runs are safe).
  tx.add(
    createAssociatedTokenAccountIdempotentInstruction(
      user,
      userCollateral,
      user,
      collateralMint,
      collateralTokenProgram,
      ASSOCIATED_TOKEN_PROGRAM_ID
    ),
    createAssociatedTokenAccountIdempotentInstruction(
      user,
      userYes,
      user,
      yesMint,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    ),
    createAssociatedTokenAccountIdempotentInstruction(
      user,
      userNo,
      user,
      noMint,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    )
  );

  // Instruction 3: buy_outcome_tokens. Account order matches the IDL exactly.
  tx.add(
    new TransactionInstruction({
      programId: PM_AMM_PROGRAM_ID,
      keys: [
        { pubkey: user, isSigner: true, isWritable: true },
        { pubkey: marketPk, isSigner: false, isWritable: false },
        { pubkey: poolPk, isSigner: false, isWritable: true },
        { pubkey: collateralReserve, isSigner: false, isWritable: true },
        { pubkey: yesMint, isSigner: false, isWritable: true },
        { pubkey: noMint, isSigner: false, isWritable: true },
        { pubkey: userCollateral, isSigner: false, isWritable: true },
        { pubkey: userYes, isSigner: false, isWritable: true },
        { pubkey: userNo, isSigner: false, isWritable: true },
        { pubkey: collateralMint, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        { pubkey: collateralTokenProgram, isSigner: false, isWritable: false },
      ],
      data: Buffer.from(concat(DISC_BUY_OUTCOME_TOKENS, u64le(amountAtoms))),
    })
  );

  // Instruction 4: Memo with the paired perp intent.
  tx.add(
    new TransactionInstruction({
      programId: MEMO_PROGRAM_ID,
      keys: [{ pubkey: user, isSigner: true, isWritable: false }],
      data: Buffer.from(enc.encode(JSON.stringify(intent))),
    })
  );

  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash('confirmed');
  tx.recentBlockhash = blockhash;
  tx.lastValidBlockHeight = lastValidBlockHeight;
  tx.feePayer = user;

  // Simulate the real transaction. Any failure is surfaced, never replaced with a memo-only tx.
  const sim = await connection.simulateTransaction(tx);
  const logs = sim.value.logs ?? [];
  if (sim.value.err) {
    console.error('buy_outcome_tokens simulation failed:', sim.value.err);
    console.error('buy_outcome_tokens simulation logs:', logs);
    throw new Error(describeBuyError(sim.value.err, logs));
  }
  console.log('buy_outcome_tokens simulation ok:', logs.slice(-3));

  return tx;
}

/** Raw atom balance of a token account, or 0 if the account does not exist. */
async function readTokenAtoms(connection: Connection, ata: PublicKey): Promise<bigint> {
  try {
    const res = await connection.getTokenAccountBalance(ata);
    return BigInt(res.value.amount);
  } catch {
    return 0n;
  }
}

/** Reads the connected wallet's USDG balance in whole USDG (0 if no token account yet). */
export async function getUsdgBalance(connection: Connection, owner: PublicKey): Promise<number> {
  try {
    const ata = getAssociatedTokenAddressSync(USDG_MINT, owner, false, TOKEN_2022_PROGRAM_ID);
    const res = await connection.getTokenAccountBalance(ata);
    return Number(res.value.uiAmount ?? 0);
  } catch {
    return 0;
  }
}

export async function buildCreateUsdgMarketTx(
  connection: Connection,
  creator: PublicKey,
  title = 'SOL > $62.00 (+3.8% Hedge Window)',
  initialUsdg = 25
): Promise<{ tx: Transaction; signers: Keypair[]; marketPda: PublicKey }> {
  const GLOBAL_STATE = new PublicKey('BRJBwgsW7x9ZESGbmQnhuoK6A9rEVHQ5wBdZjyJ7e8o2');
  const globalInfo = await connection.getAccountInfo(GLOBAL_STATE);
  if (!globalInfo) throw new Error('Global pm-AMM state not found on devnet.');
  const nextId = view(globalInfo.data).getBigUint64(40, true) + 1n;

  const idBuf = new Uint8Array(8);
  new DataView(idBuf.buffer).setBigUint64(0, nextId, true);

  const [marketPda] = PublicKey.findProgramAddressSync([enc.encode('market'), idBuf], PM_AMM_PROGRAM_ID);
  const [yesMint] = PublicKey.findProgramAddressSync([enc.encode('yes_mint'), marketPda.toBytes()], PM_AMM_PROGRAM_ID);
  const [noMint] = PublicKey.findProgramAddressSync([enc.encode('no_mint'), marketPda.toBytes()], PM_AMM_PROGRAM_ID);
  const poolPda = findPoolPda(marketPda);
  const [lpMint] = PublicKey.findProgramAddressSync([enc.encode('lp_mint'), poolPda.toBytes()], PM_AMM_PROGRAM_ID);

  const yesVault = Keypair.generate();
  const noVault = Keypair.generate();

  const usdgInfo = await connection.getAccountInfo(USDG_MINT);
  const collateralTokenProgram = usdgInfo?.owner ?? TOKEN_PROGRAM_ID;

  const colVault = getAssociatedTokenAddressSync(USDG_MINT, poolPda, true, collateralTokenProgram);
  const creatorColAta = getAssociatedTokenAddressSync(USDG_MINT, creator, false, collateralTokenProgram);
  const creatorLpAta = getAssociatedTokenAddressSync(lpMint, creator, false, TOKEN_PROGRAM_ID);

  // CreateMarket ix data: disc(8) + resolution_time i64(8) + title_len u32(4) + title bytes
  const titleBytes = enc.encode(title);
  const cmData = new Uint8Array(20 + titleBytes.length);
  cmData.set([0x67, 0xe2, 0x61, 0xeb, 0xc8, 0xbc, 0xfb, 0xfe], 0);
  const resTimeSec = BigInt(Math.floor(Date.now() / 1000) + 7 * 24 * 3600);
  new DataView(cmData.buffer).setBigInt64(8, resTimeSec, true);
  new DataView(cmData.buffer).setUint32(16, titleBytes.length, true);
  cmData.set(titleBytes, 20);

  // InitializePool ix data: disc(8) + initial_collateral u64(8) + tail(5)
  const ipData = new Uint8Array(21);
  ipData.set([0x5f, 0xb4, 0x0a, 0xac, 0x54, 0xae, 0xe8, 0x28], 0);
  new DataView(ipData.buffer).setBigUint64(8, BigInt(Math.round(initialUsdg * 1_000_000)), true);
  ipData.set([0x01, 0x32, 0x00, 0xd4, 0x17], 16);

  const tx = new Transaction();
  tx.add(
    createAssociatedTokenAccountIdempotentInstruction(
      creator,
      creatorColAta,
      creator,
      USDG_MINT,
      collateralTokenProgram,
      ASSOCIATED_TOKEN_PROGRAM_ID
    ),
    createAssociatedTokenAccountIdempotentInstruction(
      creator,
      colVault,
      poolPda,
      USDG_MINT,
      collateralTokenProgram,
      ASSOCIATED_TOKEN_PROGRAM_ID
    ),
    new TransactionInstruction({
      programId: PM_AMM_PROGRAM_ID,
      keys: [
        { pubkey: creator, isSigner: true, isWritable: true },
        { pubkey: GLOBAL_STATE, isSigner: false, isWritable: true },
        { pubkey: marketPda, isSigner: false, isWritable: true },
        { pubkey: USDG_MINT, isSigner: false, isWritable: false },
        { pubkey: yesMint, isSigner: false, isWritable: true },
        { pubkey: noMint, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
      ],
      data: Buffer.from(cmData),
    }),
    new TransactionInstruction({
      programId: PM_AMM_PROGRAM_ID,
      keys: [
        { pubkey: creator, isSigner: true, isWritable: true },
        { pubkey: marketPda, isSigner: false, isWritable: true },
        { pubkey: poolPda, isSigner: false, isWritable: true },
        { pubkey: lpMint, isSigner: false, isWritable: true },
        { pubkey: yesVault.publicKey, isSigner: true, isWritable: true },
        { pubkey: noVault.publicKey, isSigner: true, isWritable: true },
        { pubkey: colVault, isSigner: false, isWritable: true },
        { pubkey: yesMint, isSigner: false, isWritable: true },
        { pubkey: noMint, isSigner: false, isWritable: true },
        { pubkey: USDG_MINT, isSigner: false, isWritable: false },
        { pubkey: creatorColAta, isSigner: false, isWritable: true },
        { pubkey: creatorLpAta, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
        { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        { pubkey: collateralTokenProgram, isSigner: false, isWritable: false },
        { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
      ],
      data: Buffer.from(ipData),
    })
  );
  const signers = [yesVault, noVault];
  tx.feePayer = creator;
  tx.recentBlockhash = (await connection.getLatestBlockhash('confirmed')).blockhash;
  tx.partialSign(...signers);
  return { tx, signers, marketPda };
}
