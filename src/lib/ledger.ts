export interface LedgerEntryLike {
  client_submission_id: string;
  quantity: number | bigint | string;
  entry_type: "submission" | "reversal" | "adjustment";
}

export interface ComputedProgress {
  totalCompleted: bigint;
  targetCount: bigint;
  remainingCount: bigint;
  overCompletedBy: bigint;
  progressPercent: number;
  actualProgressPercent: number;
}

/**
 * Pure reference ledger calculation mirroring the authoritative PostgreSQL RPC.
 * Uses BigInt arithmetic to prevent IEEE-754 floating point precision loss.
 * Deduplicates by client_submission_id so any repeated UUID counts exactly once.
 */
export function computeAuthoritativeProgress(
  entries: readonly LedgerEntryLike[],
  targetCount: number | bigint | string
): ComputedProgress {
  const seen = new Set<string>();
  let total = BigInt(0);

  for (const entry of entries) {
    if (seen.has(entry.client_submission_id)) {
      continue;
    }
    seen.add(entry.client_submission_id);
    const qty = BigInt(entry.quantity);
    total += qty;
  }

  if (total < BigInt(0)) {
    total = BigInt(0);
  }

  const target = BigInt(targetCount);
  const safeTarget = target > BigInt(0) ? target : BigInt(1);
  const remaining = safeTarget > total ? safeTarget - total : BigInt(0);
  const overCompleted = total > safeTarget ? total - safeTarget : BigInt(0);

  // Two-decimal precision using BigInt math: round((total * 10000) / target) / 100
  const scaled = (total * BigInt(10000) + safeTarget / BigInt(2)) / safeTarget;
  const actualPercent = Number(scaled) / 100;
  const cappedPercent = Math.min(actualPercent, 100);

  return {
    totalCompleted: total,
    targetCount: safeTarget,
    remainingCount: remaining,
    overCompletedBy: overCompleted,
    progressPercent: cappedPercent,
    actualProgressPercent: actualPercent,
  };
}

/**
 * Format large integer counts nicely with comma separators (always Western digits for clarity).
 */
export function formatCount(value: number | bigint | string): string {
  try {
    const big = BigInt(value);
    return big.toLocaleString("en-US");
  } catch {
    const num = Number(value);
    return Number.isFinite(num) ? Math.trunc(num).toLocaleString("en-US") : "0";
  }
}

/**
 * Format timestamp in a readable Urdu/Pakistan-friendly local format.
 */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("ur-PK", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
