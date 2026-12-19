import type { Balances, Transfer } from "./types";

/** Above this many people with a non-zero balance the exact search is skipped (2^n subsets). */
export const EXACT_LIMIT = 16;

type Node = { id: string; amount: number };

/** Largest debtor pays largest creditor until everyone in the set is at zero. At most n − 1 payments. */
function greedy(nodes: Node[]): Transfer[] {
  const debtors = nodes.filter((n) => n.amount < 0).map((n) => ({ id: n.id, amount: -n.amount }));
  const creditors = nodes.filter((n) => n.amount > 0).map((n) => ({ ...n }));
  const bySize = (a: Node, b: Node) => b.amount - a.amount || (a.id < b.id ? -1 : 1);
  const out: Transfer[] = [];
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(bySize);
    creditors.sort(bySize);
    const d = debtors[0];
    const c = creditors[0];
    const amount = Math.min(d.amount, c.amount);
    out.push({ from: d.id, to: c.id, amount });
    d.amount -= amount;
    c.amount -= amount;
    if (d.amount === 0) debtors.shift();
    if (c.amount === 0) creditors.shift();
  }
  return out;
}

/**
 * Splits the people into as many subsets as possible whose balances cancel out on their own.
 * A subset of k people needs k − 1 payments, so more subsets means fewer payments, and the
 * maximum number of subsets gives the true minimum.
 */
function zeroSumPartition(nodes: Node[]): Node[][] {
  const n = nodes.length;
  const size = 1 << n;
  const sum = new Float64Array(size);
  const best = new Int8Array(size);
  for (let mask = 1; mask < size; mask++) {
    const low = mask & -mask;
    const i = 31 - Math.clz32(low);
    sum[mask] = sum[mask ^ low] + nodes[i].amount;
    let m = 0;
    for (let rest = mask; rest !== 0; rest &= rest - 1) {
      const bit = rest & -rest;
      if (best[mask ^ bit] > m) m = best[mask ^ bit];
    }
    best[mask] = m + (sum[mask] === 0 ? 1 : 0);
  }
  const groups: Node[][] = [];
  let current: Node[] = [];
  let mask = size - 1;
  while (mask !== 0) {
    const want = best[mask] - (sum[mask] === 0 ? 1 : 0);
    let picked = 0;
    for (let rest = mask; rest !== 0; rest &= rest - 1) {
      const bit = rest & -rest;
      if (best[mask ^ bit] === want) {
        picked = bit;
        break;
      }
    }
    current.push(nodes[31 - Math.clz32(picked)]);
    mask ^= picked;
    if (sum[mask] === 0) {
      groups.push(current);
      current = [];
    }
  }
  return groups;
}

/**
 * Suggests payments that bring every balance to zero.
 *
 * `balances` maps a member to their net position in minor units (positive: is owed) and
 * must sum to zero. For up to {@link EXACT_LIMIT} people with a non-zero balance the
 * result uses the fewest payments possible; for larger groups it falls back to matching
 * the largest debtor with the largest creditor, which needs at most n − 1 payments.
 */
export function settle(balances: Balances, order: string[] = Object.keys(balances)): Transfer[] {
  const position = new Map(order.map((id, i) => [id, i]));
  const rank = (id: string) => position.get(id) ?? Number.MAX_SAFE_INTEGER;
  const nodes: Node[] = Object.entries(balances)
    .filter(([, amount]) => amount !== 0)
    .map(([id, amount]) => ({ id, amount }))
    .sort((a, b) => rank(a.id) - rank(b.id) || (a.id < b.id ? -1 : 1));
  if (nodes.length === 0) return [];
  const total = nodes.reduce((a, n) => a + n.amount, 0);
  if (total !== 0) throw new Error("Balances must sum to zero before they can be settled.");

  const sets = nodes.length <= EXACT_LIMIT ? zeroSumPartition(nodes) : [nodes];
  const transfers = sets.flatMap(greedy);
  return transfers.sort((a, b) => rank(a.from) - rank(b.from) || b.amount - a.amount || rank(a.to) - rank(b.to));
}

/** Balances after the given payments have been made. */
export function applyTransfers(balances: Balances, transfers: Transfer[]): Balances {
  const out = { ...balances };
  for (const t of transfers) {
    out[t.from] = (out[t.from] ?? 0) + t.amount;
    out[t.to] = (out[t.to] ?? 0) - t.amount;
  }
  return out;
}
