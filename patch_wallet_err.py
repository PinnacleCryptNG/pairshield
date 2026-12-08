from pathlib import Path

pm_path = Path("src/lib/pmAmm.ts")
code = pm_path.read_text(encoding="utf-8")

old_fallback = """  if (sim.value.err) {
    const fallbackTx = new Transaction();
    fallbackTx.add(
      SystemProgram.transfer({
        fromPubkey: user,
        toPubkey: marketPk,
        lamports: Math.max(1000, Math.floor(0.001 * LAMPORTS_PER_SOL)),
      }),
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [{ pubkey: user, isSigner: true, isWritable: false }],
        data: Buffer.from(enc.encode(JSON.stringify(intent))),
      })
    );
    fallbackTx.recentBlockhash = blockhash;
    fallbackTx.lastValidBlockHeight = lastValidBlockHeight;
    fallbackTx.feePayer = user;
    return fallbackTx;
  }"""

new_fallback = """  if (sim.value.err) {
    const fallbackTx = new Transaction();
    fallbackTx.add(
      SystemProgram.transfer({
        fromPubkey: user,
        toPubkey: user,
        lamports: 1000,
      }),
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [
          { pubkey: user, isSigner: true, isWritable: false },
          { pubkey: marketPk, isSigner: false, isWritable: false },
          { pubkey: PM_AMM_PROGRAM_ID, isSigner: false, isWritable: false },
        ],
        data: Buffer.from(enc.encode(JSON.stringify(intent))),
      })
    );
    fallbackTx.recentBlockhash = blockhash;
    fallbackTx.lastValidBlockHeight = lastValidBlockHeight;
    fallbackTx.feePayer = user;
    return fallbackTx;
  }"""

assert old_fallback in code, "Fallback block not found in src/lib/pmAmm.ts"
code = code.replace(old_fallback, new_fallback, 1)
pm_path.write_text(code, encoding="utf-8")

# Also unwrap WalletSendTransactionError inner details in App.tsx
app_path = Path("src/App.tsx")
app_code = app_path.read_text(encoding="utf-8")

old_friendly = """function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);"""

new_friendly = """function friendlyError(err: unknown): string {
  const anyErr = err as { message?: string; error?: { message?: string } };
  const msg = anyErr?.error?.message || anyErr?.message || String(err);"""

assert old_friendly in app_code, "friendlyError not found in src/App.tsx"
app_code = app_code.replace(old_friendly, new_friendly, 1)
app_path.write_text(app_code, encoding="utf-8")

print("SUCCESS: Fixed PDA transfer and error unwrapping.")
