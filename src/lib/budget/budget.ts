export type BudgetAllocation = {
  channel: string;
  amount: number;
  percent: number;
};

export const DEFAULT_BUDGET_CHANNELS = [
  "Paid Ads",
  "Social Media",
  "Email",
  "Video",
  "Landing Page",
];

/**
 * Pure suggestion: splits a total budget evenly across the selected channels,
 * rounding to whole units and adjusting the last channel so the sum equals total.
 * No performance claims; nothing is persisted.
 */
export function suggestBudgetSplit(total: number, channels: string[]): BudgetAllocation[] {
  if (!channels || channels.length === 0) return [];
  const safeTotal = Number.isFinite(total) && total >= 0 ? total : 0;
  const base = Math.floor(safeTotal / channels.length);
  const remainder = safeTotal - base * channels.length;
  return channels.map((channel, index) => {
    const amount = index < remainder ? base + 1 : base;
    const percent = safeTotal > 0 ? Math.round((amount / safeTotal) * 100) : 0;
    return { channel, amount, percent };
  });
}

/** Rebalance so allocations sum to total (adjusts last entry). */
export function rebalanceBudget(
  allocations: BudgetAllocation[],
  total: number,
): BudgetAllocation[] {
  if (allocations.length === 0) return [];
  const safeTotal = Number.isFinite(total) && total >= 0 ? total : 0;
  const sum = allocations.reduce((acc, a) => acc + a.amount, 0);
  const diff = safeTotal - sum;
  const result = allocations.map((a) => ({ ...a }));
  if (result.length > 0) {
    const last = result[result.length - 1]!;
    last.amount = Math.max(0, last.amount + diff);
    last.percent = safeTotal > 0 ? Math.round((last.amount / safeTotal) * 100) : 0;
  }
  return result;
}

/** Returns true if allocations sum to total. */
export function budgetSumsToTotal(allocations: BudgetAllocation[], total: number): boolean {
  const sum = allocations.reduce((acc, a) => acc + a.amount, 0);
  return sum === total;
}
