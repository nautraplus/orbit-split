// OrbitSplit core logic — pure, dependency-free, stroop-exact.
// 1 XLM = 10,000,000 stroops. All money math is integer (BigInt) so a
// split always sums back to the exact total the sender approved.

export const STROOPS_PER_XLM = 10_000_000n;
export const MAX_RECIPIENTS = 20; // Stellar allows 100 ops/tx; 20 keeps UX sane
export const BASE_FEE_STROOPS = 100n;

const ADDRESS_RE = /^G[A-Z2-7]{55}$/;

export function isValidStellarAddress(address) {
  return typeof address === "string" && ADDRESS_RE.test(address.trim());
}

/** Parse an XLM decimal string into stroops (BigInt). Throws on bad input. */
export function xlmToStroops(value) {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,7})?$/.test(text)) {
    throw new Error(`Invalid XLM amount: "${value}" (max 7 decimal places)`);
  }
  const [whole, frac = ""] = text.split(".");
  return BigInt(whole) * STROOPS_PER_XLM + BigInt(frac.padEnd(7, "0"));
}

/** Format stroops (BigInt) as a trimmed XLM decimal string. */
export function stroopsToXlm(stroops) {
  const negative = stroops < 0n;
  const abs = negative ? -stroops : stroops;
  const whole = abs / STROOPS_PER_XLM;
  const frac = String(abs % STROOPS_PER_XLM).padStart(7, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${frac ? "." + frac : ""}`;
}

/**
 * Validate a split plan. Returns { ok, errors[] } — never throws.
 * plan: { totalXlm, recipients: [{ name, address, percent }], memo }
 */
export function validatePlan(plan) {
  const errors = [];
  let totalStroops = 0n;
  try {
    totalStroops = xlmToStroops(plan.totalXlm);
    if (totalStroops <= 0n) errors.push("Total amount must be greater than zero.");
  } catch (e) {
    errors.push(e.message);
  }

  const recipients = plan.recipients ?? [];
  if (recipients.length === 0) errors.push("Add at least one recipient.");
  if (recipients.length > MAX_RECIPIENTS) {
    errors.push(`At most ${MAX_RECIPIENTS} recipients per split.`);
  }

  const seen = new Set();
  let percentSum = 0;
  recipients.forEach((r, i) => {
    const label = r.name?.trim() || `Recipient ${i + 1}`;
    if (!isValidStellarAddress(r.address ?? "")) {
      errors.push(`${label}: invalid Stellar address (must start with G, 56 chars).`);
    } else if (seen.has(r.address.trim())) {
      errors.push(`${label}: duplicate address in this split.`);
    } else {
      seen.add(r.address.trim());
    }
    const pct = Number(r.percent);
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
      errors.push(`${label}: percent must be between 0 and 100.`);
    } else {
      percentSum += pct;
    }
  });

  if (recipients.length && Math.abs(percentSum - 100) > 0.001) {
    errors.push(`Percents must add up to 100% (currently ${percentSum.toFixed(2)}%).`);
  }

  const memo = (plan.memo ?? "").trim();
  if (memo && new TextEncoder().encode(memo).length > 28) {
    errors.push("Memo is too long (Stellar text memos max 28 bytes).");
  }

  return { ok: errors.length === 0, errors, totalStroops };
}

/**
 * Compute exact per-recipient stroop amounts. Rounding remainder goes to
 * the largest recipient so the parts always sum to the total exactly.
 */
export function computeSplit(plan) {
  const { ok, errors, totalStroops } = validatePlan(plan);
  if (!ok) throw new Error(errors.join(" "));

  const parts = plan.recipients.map((r) => {
    // percent may have 2 decimals -> basis points for exact integer math
    const bps = BigInt(Math.round(Number(r.percent) * 100));
    return {
      name: r.name?.trim() || "Recipient",
      address: r.address.trim(),
      percent: Number(r.percent),
      stroops: (totalStroops * bps) / 10_000n,
    };
  });

  const allocated = parts.reduce((sum, p) => sum + p.stroops, 0n);
  const remainder = totalStroops - allocated;
  if (remainder !== 0n) {
    const largest = parts.reduce((a, b) => (b.stroops > a.stroops ? b : a));
    largest.stroops += remainder;
  }

  const feeStroops = BASE_FEE_STROOPS * BigInt(parts.length);
  return {
    totalStroops,
    feeStroops,
    totalWithFeeStroops: totalStroops + feeStroops,
    parts: parts.map((p) => ({ ...p, amountXlm: stroopsToXlm(p.stroops) })),
  };
}

/** Build a portable receipt object for export / audit. */
export function buildReceipt({ plan, split, txHash, sourceAddress, network, createdAt }) {
  return {
    app: "OrbitSplit",
    version: 1,
    network,
    createdAt: createdAt ?? new Date().toISOString(),
    source: sourceAddress,
    memo: (plan.memo ?? "").trim() || null,
    totalXlm: stroopsToXlm(split.totalStroops),
    networkFeeXlm: stroopsToXlm(split.feeStroops),
    recipients: split.parts.map((p) => ({
      name: p.name,
      address: p.address,
      percent: p.percent,
      amountXlm: p.amountXlm,
    })),
    transactionHash: txHash ?? null,
    explorerUrl: txHash
      ? `https://stellar.expert/explorer/${network === "public" ? "public" : "testnet"}/tx/${txHash}`
      : null,
  };
}

export function receiptToCsv(receipt) {
  const esc = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const rows = [
    ["name", "address", "percent", "amount_xlm", "tx_hash", "network"].join(","),
    ...receipt.recipients.map((r) =>
      [esc(r.name), esc(r.address), r.percent, r.amountXlm, esc(receipt.transactionHash), receipt.network].join(",")
    ),
  ];
  return rows.join("\n") + "\n";
}
