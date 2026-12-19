import { allocate } from "./money";

export type QuickSplit = {
  /** Tip in minor units, rounded half up. */
  tip: number;
  grandTotal: number;
  /** One figure per person, in the order given. Always adds up to `grandTotal`. */
  perPerson: number[];
};

/**
 * One-off bill split used on the landing page.
 * `tipPercent` may have decimals (12.5). `weights` are optional uneven shares, one per
 * person; when left out everyone pays the same.
 */
export function quickSplit(total: number, people: number, tipPercent: number, weights?: number[]): QuickSplit {
  const n = Math.max(1, Math.floor(people));
  const bill = Math.max(0, Math.round(total));
  const pct = Number.isFinite(tipPercent) && tipPercent > 0 ? tipPercent : 0;
  const tip = Math.floor((bill * Math.round(pct * 100) + 5000) / 10000);
  const grandTotal = bill + tip;
  const w = Array.from({ length: n }, (_, i) => {
    const raw = weights?.[i];
    return raw === undefined || !Number.isFinite(raw) || raw < 0 ? 100 : Math.round(raw * 100);
  });
  return { tip, grandTotal, perPerson: allocate(grandTotal, w) };
}
