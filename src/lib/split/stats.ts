import { computeEntry } from "./compute";
import type { Entry, Group } from "./types";

/**
 * A member can only leave while no entry mentions them; otherwise past balances would change. A mention with
 * an amount of zero counts too: an entry that names someone outside the group cannot be read back.
 */
export const memberInUse = (group: Pick<Group, "entries" | "repeats">, memberId: string): boolean =>
  group.entries.some((entry) => mentions(entry, memberId)) || (group.repeats ?? []).some((rule) => mentions(rule.entry, memberId));

export type CategoryTotal = { category: string; total: number; count: number };
export type MemberTotal = { memberId: string; paid: number; share: number };
export type MonthTotal = { month: string; total: number; count: number; byCategory: Record<string, number> };

export type Stats = {
  /** Spending in the group currency: expenses minus refunds and income. Transfers are not spending. */
  total: number;
  count: number;
  byCategory: CategoryTotal[];
  byMember: MemberTotal[];
  byMonth: MonthTotal[];
};

/**
 * Totals for a set of entries (pass a filtered list to summarise part of a group).
 * Refunds and income count as negative spending; repayments between members are ignored.
 */
export function computeStats(group: Group, entries: Entry[] = group.entries): Stats {
  const categories = new Map<string, CategoryTotal>();
  const months = new Map<string, MonthTotal>();
  const members = new Map<string, MemberTotal>(group.members.map((m) => [m.id, { memberId: m.id, paid: 0, share: 0 }]));
  let total = 0;
  let count = 0;
  for (const entry of entries) {
    if (entry.kind === "transfer") continue;
    const r = computeEntry(entry, group);
    const sign = entry.kind === "income" ? -1 : 1;
    total += sign * r.totalGroup;
    count += 1;
    const c = categories.get(entry.category) ?? { category: entry.category, total: 0, count: 0 };
    c.total += sign * r.totalGroup;
    c.count += 1;
    categories.set(entry.category, c);
    const key = entry.date.slice(0, 7);
    const m = months.get(key) ?? { month: key, total: 0, count: 0, byCategory: {} };
    m.total += sign * r.totalGroup;
    m.count += 1;
    m.byCategory[entry.category] = (m.byCategory[entry.category] ?? 0) + sign * r.totalGroup;
    months.set(key, m);
    for (const [id, v] of Object.entries(r.paidGroup)) {
      const t = members.get(id);
      if (t) t.paid += sign * v;
    }
    for (const [id, v] of Object.entries(r.sharesGroup)) {
      const t = members.get(id);
      if (t) t.share += sign * v;
    }
  }
  return {
    total,
    count,
    byCategory: [...categories.values()].sort((a, b) => b.total - a.total),
    byMember: [...members.values()],
    byMonth: [...months.values()].sort((a, b) => (a.month < b.month ? -1 : 1)),
  };
}

export type EntryFilter = {
  query?: string;
  memberId?: string;
  category?: string;
  kind?: Entry["kind"];
  from?: string;
  to?: string;
};

/** True when the entry involves the member as payer, recipient or participant. */
export function involves(entry: Entry, memberId: string): boolean {
  if (entry.payers.some((p) => p.memberId === memberId && p.amount > 0)) return true;
  const s = entry.split;
  switch (s.type) {
    case "equal":
      return s.members.includes(memberId);
    case "exact":
      return (s.amounts[memberId] ?? 0) > 0;
    case "percent":
      return (s.percents[memberId] ?? 0) > 0;
    case "shares":
      return (s.shares[memberId] ?? 0) > 0;
    case "itemized":
      return s.items.some((i) => i.members.includes(memberId));
  }
}

/**
 * True when the entry names the member anywhere, also with an amount of zero. An entry may only name people
 * who are in the group, so this is the test for "can this member leave".
 */
export function mentions(entry: Pick<Entry, "payers" | "split">, memberId: string): boolean {
  if (entry.payers.some((p) => p.memberId === memberId)) return true;
  const has = (values: Record<string, number>) => Object.prototype.hasOwnProperty.call(values, memberId);
  const s = entry.split;
  switch (s.type) {
    case "equal":
      return s.members.includes(memberId);
    case "exact":
      return has(s.amounts);
    case "percent":
      return has(s.percents);
    case "shares":
      return has(s.shares);
    case "itemized":
      return s.items.some((i) => i.members.includes(memberId));
  }
}

export function filterEntries(group: Group, filter: EntryFilter): Entry[] {
  const q = filter.query?.trim().toLowerCase() ?? "";
  const names = new Map(group.members.map((m) => [m.id, m.name.toLowerCase()]));
  return group.entries.filter((e) => {
    if (filter.kind && e.kind !== filter.kind) return false;
    if (filter.category && (e.kind === "transfer" || e.category !== filter.category)) return false;
    if (filter.memberId && !involves(e, filter.memberId)) return false;
    if (filter.from && e.date < filter.from) return false;
    if (filter.to && e.date > filter.to) return false;
    if (q) {
      const haystack = [
        e.description,
        e.note ?? "",
        ...e.payers.map((p) => names.get(p.memberId) ?? ""),
        ...(e.split.type === "itemized" ? e.split.items.map((i) => i.name) : []),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/** Newest first; entries on the same day keep the order they were added in, newest on top. */
export function sortEntries(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
}
