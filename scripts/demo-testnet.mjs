// OrbitSplit end-to-end testnet demo.
// Creates throwaway testnet accounts via Friendbot, sends ONE Stellar
// transaction with multiple payment operations (the split), then verifies
// it on Horizon. No real funds, no committed secrets: keys live only in
// this process and are never printed.
import { Keypair, Horizon, TransactionBuilder, Operation, Asset, Memo, Networks, BASE_FEE } from "@stellar/stellar-sdk";
import { computeSplit, buildReceipt } from "../src/split.js";

const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");

async function fund(keypair) {
  const res = await fetch(`https://friendbot.stellar.org?addr=${keypair.publicKey()}`);
  if (!res.ok) throw new Error(`Friendbot failed for ${keypair.publicKey()}: ${res.status}`);
}

const source = Keypair.random();
const recipients = [
  { name: "Video editor", keypair: Keypair.random(), percent: 50 },
  { name: "Thumbnail designer", keypair: Keypair.random(), percent: 30 },
  { name: "Co-host", keypair: Keypair.random(), percent: 20 },
];

console.log("Funding demo accounts on testnet via Friendbot…");
await Promise.all([fund(source), ...recipients.map((r) => fund(r.keypair))]);

const plan = {
  totalXlm: "120",
  memo: "orbit-ep12-split",
  recipients: recipients.map((r) => ({
    name: r.name, address: r.keypair.publicKey(), percent: r.percent,
  })),
};
const split = computeSplit(plan);
console.log("Split plan:", split.parts.map((p) => `${p.name} ${p.percent}% = ${p.amountXlm} XLM`).join(" · "));

const account = await horizon.loadAccount(source.publicKey());
const builder = new TransactionBuilder(account, {
  fee: BASE_FEE,
  networkPassphrase: Networks.TESTNET,
}).addMemo(Memo.text(plan.memo));

for (const part of split.parts) {
  builder.addOperation(Operation.payment({
    destination: part.address,
    asset: Asset.native(),
    amount: part.amountXlm,
  }));
}

const tx = builder.setTimeout(180).build();
tx.sign(source);
const expectedHash = tx.hash().toString("hex");
let result;
try {
  result = await horizon.submitTransaction(tx);
} catch (err) {
  // Horizon can time out after the transaction already landed; the hash is
  // deterministic, so poll for it instead of resubmitting (no double-send).
  console.log("Submit timed out; polling Horizon for hash", expectedHash);
  for (let i = 0; i < 12 && !result; i++) {
    await new Promise((r) => setTimeout(r, 5000));
    try {
      const found = await horizon.transactions().transaction(expectedHash).call();
      if (found.successful) result = { hash: expectedHash };
    } catch { /* not landed yet */ }
  }
  if (!result) throw err;
}
console.log("Submitted. Hash:", result.hash);

// Verify independently through Horizon.
const fetched = await horizon.transactions().transaction(result.hash).call();
const ops = await horizon.operations().forTransaction(result.hash).call();
console.log(`Verified on Horizon: successful=${fetched.successful}, operations=${ops.records.length}, memo="${fetched.memo}"`);
for (const op of ops.records) {
  console.log(`  payment ${op.amount} XLM -> ${op.to}`);
}
if (!fetched.successful || ops.records.length !== split.parts.length) {
  throw new Error("Verification mismatch");
}

const receipt = buildReceipt({
  plan, split, txHash: result.hash,
  sourceAddress: source.publicKey(), network: "testnet",
});
console.log("\nReceipt:\n" + JSON.stringify(receipt, null, 2));
