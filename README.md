# OrbitSplit

**One payment in. Everyone paid, atomically.**

OrbitSplit splits a creator's revenue across their whole team — editors,
designers, co-hosts, moderators — by exact percentages, in a **single Stellar
transaction**. Stellar transactions can contain many operations and are
atomic: either every payment lands, or none of them do. No partial payouts,
no spreadsheet reconciliation, no "I'll send yours tomorrow".

Built for **Stellar Hacks: Full Orbit** (Dec 14–29, 2026).

## Proof it runs on Stellar (testnet)

A real 120 XLM split to three recipients, executed and verified on testnet:

- Transaction: [`29321dcf233d6f21e9445c250fef3f8bf507b7f7664688afc6e021f2eb4a1e7a`](https://stellar.expert/explorer/testnet/tx/29321dcf233d6f21e9445c250fef3f8bf507b7f7664688afc6e021f2eb4a1e7a)
- 3 payment operations in 1 transaction (60 / 36 / 24 XLM = 50% / 30% / 20%)
- Memo: `orbit-ep12-split` · Total network fee: 0.00003 XLM

## Who it is for

Small creator teams and indie collectives who split income by agreed
percentages. Today that means manual transfers, screenshots as "proof", and
rounding arguments. OrbitSplit turns the agreement into one transaction and
one receipt anyone can verify on an explorer.

## Features

- **Stroop-exact split math** — all amounts computed as integer stroops
  (BigInt), remainder assigned deterministically, parts always sum to the
  approved total. No floating-point money, ever.
- **Up to 20 recipients** per split, percentage shares with 2-decimal
  precision, even-split and creator-template presets.
- **Validation before signing** — address format, duplicate detection,
  percent totals, memo byte length (28-byte Stellar limit), all checked
  with human-readable errors.
- **Live preview** — per-recipient amounts, share bar, network fee, and the
  exact balance required, updated as you type.
- **One-click testnet demo wallet** — throwaway account generated in the
  browser, funded by Friendbot. The secret key never leaves the page and is
  never stored or transmitted.
- **Atomic submission with timeout recovery** — if Horizon times out after
  the transaction landed, OrbitSplit polls by the deterministic transaction
  hash instead of resubmitting, so a split can never double-pay.
- **Verifiable receipts** — export JSON or CSV with recipients, shares,
  amounts, memo, hash, and explorer link for accounting/audit.
- **Honest failure** — if any operation would fail, the whole transaction
  fails and nobody is charged; result codes are surfaced to the user.

## Architecture

```
index.html          Single-page app (no build step)
src/split.js        Pure core logic: validation, stroop math, receipts
scripts/demo-testnet.mjs   End-to-end testnet proof (Friendbot -> split -> verify)
tests/split.test.mjs       Unit tests for the core logic
```

The web app loads `@stellar/stellar-sdk` from a CDN via an import map and
talks directly to Horizon testnet (`horizon-testnet.stellar.org`). There is
no backend and no custody: signing happens in the browser with the demo
keypair. The same `src/split.js` core powers the UI, the demo script, and
the tests, so what is tested is exactly what ships.

## Run it

```bash
npm install
npm test          # unit tests (no network)
npm run demo      # real testnet split via Friendbot + Horizon verification
npm start         # serve the web app at http://localhost:4173
```

No environment variables, no secrets, no API keys. Node 20+.

In the web app: adjust the split, click **Create & fund demo wallet**, then
**Send split on testnet**, and verify the hash on Stellar Expert.

## Why Stellar

- **Multi-operation transactions** make revenue splits atomic by design.
- **Fees** are ~0.00001 XLM per operation — a 20-person split costs a
  fraction of a cent.
- **Finality in ~5 seconds** with a public, verifiable record.
- **Memos** carry the invoice/episode tag into the permanent record.

## Honest limitations & roadmap

- Demo uses a throwaway testnet wallet. Mainnet support would integrate a
  real wallet (e.g. Freighter) instead of generating keys in-page — the
  split/validation/receipt core is already network-agnostic.
- XLM only today; issued assets (e.g. USDC on Stellar) are a natural next
  step via trustline checks in validation.
- Roadmap: saved team templates, recurring splits, SEP-7 payment links so a
  sponsor can fund a split directly, and Soroban escrow for milestone-based
  releases.

## License

MIT
