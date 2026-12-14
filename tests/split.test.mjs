import assert from "node:assert/strict";
import {
  xlmToStroops, stroopsToXlm, validatePlan, computeSplit,
  buildReceipt, receiptToCsv, isValidStellarAddress,
} from "../src/split.js";

const A = "GAIRISXKPLOWZBMFRPU5XRGUUX3VMA3ZEWKBM5MSNRU3CHV6P4PYZ74D";
const B = "GBZXN7PIRZGNMHGA7MUUUF4GWPY5AYPV6LY4UV2GL6VJGIQRXFDNMADI";
const C = "GCVWQ2XKXZ7K2J5Q7Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5Q5".slice(0, 56).padEnd(56, "A");

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("ok -", name); };

test("xlm/stroop conversion round-trips", () => {
  assert.equal(xlmToStroops("1"), 10_000_000n);
  assert.equal(xlmToStroops("0.0000001"), 1n);
  assert.equal(xlmToStroops("350.1234567"), 3_501_234_567n);
  assert.equal(stroopsToXlm(3_501_234_567n), "350.1234567");
  assert.equal(stroopsToXlm(10_000_000n), "1");
  assert.throws(() => xlmToStroops("1.12345678"));
  assert.throws(() => xlmToStroops("-5"));
  assert.throws(() => xlmToStroops("abc"));
});

test("address validation", () => {
  assert.ok(isValidStellarAddress(A));
  assert.ok(!isValidStellarAddress("hello"));
  assert.ok(!isValidStellarAddress(A.slice(0, 55)));
  assert.ok(!isValidStellarAddress("S" + A.slice(1)));
});

test("split sums exactly, remainder to largest", () => {
  const split = computeSplit({
    totalXlm: "100",
    recipients: [
      { name: "Editor", address: A, percent: 33.33 },
      { name: "Designer", address: B, percent: 33.33 },
      { name: "Host", address: C, percent: 33.34 },
    ],
  });
  const sum = split.parts.reduce((s, p) => s + p.stroops, 0n);
  assert.equal(sum, split.totalStroops);
  assert.equal(split.feeStroops, 300n);
});

test("tiny split still exact", () => {
  const split = computeSplit({
    totalXlm: "0.0000010",
    recipients: [
      { name: "A", address: A, percent: 50 },
      { name: "B", address: B, percent: 50 },
    ],
  });
  assert.equal(split.parts[0].stroops + split.parts[1].stroops, 10n);
});

test("validation catches bad plans", () => {
  assert.ok(!validatePlan({ totalXlm: "10", recipients: [] }).ok);
  assert.ok(!validatePlan({ totalXlm: "10", recipients: [{ name: "X", address: A, percent: 90 }] }).ok);
  assert.ok(!validatePlan({
    totalXlm: "10",
    recipients: [
      { name: "X", address: A, percent: 50 },
      { name: "Y", address: A, percent: 50 },
    ],
  }).ok);
  assert.ok(!validatePlan({
    totalXlm: "10", memo: "x".repeat(29),
    recipients: [{ name: "X", address: A, percent: 100 }],
  }).ok);
  assert.ok(validatePlan({
    totalXlm: "10", memo: "invoice-42",
    recipients: [{ name: "X", address: A, percent: 100 }],
  }).ok);
});

test("receipt + csv export", () => {
  const plan = { totalXlm: "25", memo: "ep-12", recipients: [
    { name: "Editor", address: A, percent: 60 },
    { name: "Host", address: B, percent: 40 },
  ]};
  const receipt = buildReceipt({
    plan, split: computeSplit(plan), txHash: "abc123",
    sourceAddress: C, network: "testnet", createdAt: "2026-12-14T00:00:00Z",
  });
  assert.equal(receipt.totalXlm, "25");
  assert.equal(receipt.recipients[0].amountXlm, "15");
  assert.match(receipt.explorerUrl, /testnet\/tx\/abc123/);
  const csv = receiptToCsv(receipt);
  assert.match(csv, /"Editor"/);
  assert.equal(csv.trim().split("\n").length, 3);
});

console.log(`\n${passed} tests passed`);
