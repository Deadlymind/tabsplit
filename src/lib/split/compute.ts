import { allocate, convertMinor, currencyDecimals, seedFromId } from "./money";
import type { Balances, Entry, Group, ItemLine, Split } from "./types";

export type Amounts = Record<string, number>;

function fromArrays(ids: string[], values: number[]): Amounts {
  const out: Amounts = {};
  ids.forEach((id, i) => {
    if (values[i] !== 0) out[id] = (out[id] ?? 0) + values[i];
  });
  return out;
}

/** Keeps `ids` in the group's member order so that results do not depend on tap order. */
function inMemberOrder(ids: string[], order: string[]): string[] {
  const pos = new Map(order.map((id, i) => [id, i]));
  return [...new Set(ids)].sort((a, b) => (pos.get(a) ?? 1e9) - (pos.get(b) ?? 1e9) || (a < b ? -1 : 1));
}

/** Per-person subtotals of the receipt lines, before tax and tip. */
export function itemSubtotals(items: ItemLine[], order: string[], seed: number): Amounts {
  const out: Amounts = {};
  items.forEach((item, index) => {
    const ids = inMemberOrder(item.members, order);
    if (ids.length === 0 || item.amount === 0) return;
    const parts = allocate(item.amount, ids.map(() => 1), seed + index);
    ids.forEach((id, i) => (out[id] = (out[id] ?? 0) + parts[i]));
  });
  return out;
}

/**
 * What each person consumed, in the entry's currency. The result always adds up to
 * `amount`: if stored figures do not (for example a hand-edited import), they are used
 * as proportions instead.
 */
export function splitShares(split: Split, amount: number, order: string[], seed: number): Amounts {
  let ids: string[] = [];
  let weights: number[] = [];
  switch (split.type) {
    case "equal":
      ids = inMemberOrder(split.members, order);
      weights = ids.map(() => 1);
      break;
    case "exact":
      ids = inMemberOrder(Object.keys(split.amounts).filter((id) => split.amounts[id] > 0), order);
      weights = ids.map((id) => split.amounts[id]);
      break;
    case "percent":
      ids = inMemberOrder(Object.keys(split.percents).filter((id) => split.percents[id] > 0), order);
      weights = ids.map((id) => split.percents[id]);
      break;
    case "shares":
      ids = inMemberOrder(Object.keys(split.shares).filter((id) => split.shares[id] > 0), order);
      weights = ids.map((id) => split.shares[id]);
      break;
    case "itemized": {
      const subtotals = itemSubtotals(split.items, order, seed);
      ids = inMemberOrder(Object.keys(subtotals), order);
      const base = ids.map((id) => subtotals[id]);
      const extras = allocate(split.tax + split.tip, base, seed);
      weights = base.map((b, i) => b + extras[i]);
      break;
    }
  }
  if (ids.length === 0) return {};
  return fromArrays(ids, allocate(amount, weights, seed));
}

export type EntryResult = {
  /** The entry's amount in the group currency. */
  totalGroup: number;
  /** Entry currency. */
  shares: Amounts;
  paid: Amounts;
  /** Group currency. */
  sharesGroup: Amounts;
  paidGroup: Amounts;
  /** Group currency. Positive: the group owes this person. Always sums to zero. */
  net: Amounts;
};

/** Works out one entry: who paid what, who consumed what, and the effect on balances. */
export function computeEntry(entry: Entry, group: Pick<Group, "currency" | "members">): EntryResult {
  const order = group.members.map((m) => m.id);
  const seed = seedFromId(entry.id);
  const amount = Math.max(0, Math.round(entry.amount));

  const payerIds = inMemberOrder(
    entry.payers.filter((p) => p.amount > 0).map((p) => p.memberId),
    order,
  );
  const payerWeights = payerIds.map((id) =>
    entry.payers.filter((p) => p.memberId === id).reduce((a, p) => a + Math.max(0, p.amount), 0),
  );
  const paid = fromArrays(payerIds, allocate(amount, payerWeights, seed));

  let shares = splitShares(entry.split, amount, order, seed);
  // Nobody to charge: leave the money with whoever paid, so the entry changes no balance.
  if (Object.keys(shares).length === 0) shares = { ...paid };
  // Nobody paid (only possible in an imported file): charging the shares with nobody credited leaves balances
  // that do not sum to zero, and settling them throws on every visit.
  if (Object.keys(paid).length === 0) shares = {};

  const totalGroup =
    entry.currency === group.currency
      ? amount
      : convertMinor(amount, entry.rate, currencyDecimals(entry.currency), currencyDecimals(group.currency));

  const toGroup = (o: Amounts): Amounts => {
    const ids = inMemberOrder(Object.keys(o), order);
    return fromArrays(ids, allocate(totalGroup, ids.map((id) => o[id]), seed));
  };
  const sharesGroup = toGroup(shares);
  const paidGroup = toGroup(paid);

  const net: Amounts = {};
  const direction = entry.kind === "income" ? -1 : 1;
  for (const [id, v] of Object.entries(paidGroup)) net[id] = (net[id] ?? 0) + direction * v;
  for (const [id, v] of Object.entries(sharesGroup)) net[id] = (net[id] ?? 0) - direction * v;
  return { totalGroup, shares, paid, sharesGroup, paidGroup, net };
}

/** Net position of every member in the group currency. Positive: is owed money. Sums to zero. */
export function computeBalances(group: Group): Balances {
  const balances: Balances = {};
  for (const m of group.members) balances[m.id] = 0;
  for (const entry of group.entries) {
    const { net } = computeEntry(entry, group);
    for (const [id, v] of Object.entries(net)) balances[id] = (balances[id] ?? 0) + v;
  }
  return balances;
}

export type BreakdownLine = {
  entry: Entry;
  /** Signed effect on this member's balance, group currency. */
  net: number;
  paid: number;
  share: number;
};

export type Breakdown = {
  /** Paid towards shared expenses. */
  paid: number;
  /** This member's share of shared expenses. */
  share: number;
  /** Repayments sent to and received from other members. */
  sent: number;
  received: number;
  /** Refunds or income this member collected for the group, and their share of it. */
  incomeHeld: number;
  incomeShare: number;
  net: number;
  lines: BreakdownLine[];
};

/** How one member's balance came about. net = paid − share + sent − received − incomeHeld + incomeShare. */
export function memberBreakdown(group: Group, memberId: string): Breakdown {
  const b: Breakdown = { paid: 0, share: 0, sent: 0, received: 0, incomeHeld: 0, incomeShare: 0, net: 0, lines: [] };
  for (const entry of group.entries) {
    const r = computeEntry(entry, group);
    const paid = r.paidGroup[memberId] ?? 0;
    const share = r.sharesGroup[memberId] ?? 0;
    if (paid === 0 && share === 0) continue;
    if (entry.kind === "expense") {
      b.paid += paid;
      b.share += share;
    } else if (entry.kind === "transfer") {
      b.sent += paid;
      b.received += share;
    } else {
      b.incomeHeld += paid;
      b.incomeShare += share;
    }
    const net = r.net[memberId] ?? 0;
    b.net += net;
    b.lines.push({ entry, net, paid, share });
  }
  return b;
}

export type IssueCode =
  | "amount"
  | "rate"
  | "no-payer"
  | "payers-sum"
  | "no-participants"
  | "split-sum"
  | "percent-sum"
  | "items-empty"
  | "items-unassigned"
  | "items-sum"
  | "transfer-same"
  | "unknown-member"
  | "date"
  | "until";

export type Issue = { code: IssueCode; message: string; /** Minor units (or hundredths of a percent) still to assign; negative when over. */ diff?: number };

export const PERCENT_TOTAL = 10000;

/** Sum of the receipt lines plus tax and tip. */
export function itemizedTotal(split: Extract<Split, { type: "itemized" }>): number {
  return split.items.reduce((a, i) => a + i.amount, 0) + split.tax + split.tip;
}

/** Everything that stops an entry from being saved. An empty list means it reconciles exactly. */
export function validateEntry(entry: Entry, group: Pick<Group, "currency" | "members">): Issue[] {
  const issues: Issue[] = [];
  const known = new Set(group.members.map((m) => m.id));
  if (!Number.isSafeInteger(entry.amount) || entry.amount <= 0) {
    issues.push({ code: "amount", message: "Enter an amount greater than zero." });
  } else if (entry.amount > 1e13) {
    // The same limit the saved data is checked against on the next visit.
    issues.push({ code: "amount", message: "This amount is too large to save." });
  }
  if (entry.currency !== group.currency) {
    if (!(Number.isFinite(entry.rate) && entry.rate > 0 && entry.rate <= 1e9)) issues.push({ code: "rate", message: "Enter the exchange rate to the group currency." });
    else if (entry.amount > 0 && issues.length === 0) {
      // An entry that counts for nothing, or for more than can be stored, would change no balance without a word.
      const converted = convertMinor(entry.amount, entry.rate, currencyDecimals(entry.currency), currencyDecimals(group.currency));
      if (converted === 0 || converted > 1e13) issues.push({ code: "rate", message: "At this rate the amount is too small or too large to count. Check the rate." });
    }
  }
  const payers = entry.payers.filter((p) => p.amount > 0);
  if (payers.length === 0) {
    issues.push({ code: "no-payer", message: entry.kind === "income" ? "Choose who received the money." : "Choose who paid." });
  } else {
    const diff = entry.amount - payers.reduce((a, p) => a + p.amount, 0);
    if (diff !== 0 && entry.amount > 0) {
      issues.push({ code: "payers-sum", message: "The amounts paid do not add up to the total.", diff });
    }
  }
  const split = entry.split;
  const referenced: string[] = payers.map((p) => p.memberId);
  switch (split.type) {
    case "equal":
      referenced.push(...split.members);
      if (split.members.length === 0) issues.push({ code: "no-participants", message: "Choose at least one person to split between." });
      break;
    case "exact": {
      const ids = Object.keys(split.amounts).filter((id) => split.amounts[id] > 0);
      referenced.push(...ids);
      const diff = entry.amount - ids.reduce((a, id) => a + split.amounts[id], 0);
      if (ids.length === 0) issues.push({ code: "no-participants", message: "Enter an amount for at least one person.", diff });
      else if (diff !== 0) issues.push({ code: "split-sum", message: "The amounts do not add up to the total.", diff });
      break;
    }
    case "percent": {
      const ids = Object.keys(split.percents).filter((id) => split.percents[id] > 0);
      referenced.push(...ids);
      const diff = PERCENT_TOTAL - ids.reduce((a, id) => a + split.percents[id], 0);
      if (ids.length === 0) issues.push({ code: "no-participants", message: "Enter a percentage for at least one person.", diff });
      else if (diff !== 0) issues.push({ code: "percent-sum", message: "The percentages do not add up to 100%.", diff });
      break;
    }
    case "shares": {
      const ids = Object.keys(split.shares).filter((id) => split.shares[id] > 0);
      referenced.push(...ids);
      if (ids.length === 0) issues.push({ code: "no-participants", message: "Give at least one person a share." });
      break;
    }
    case "itemized": {
      const lines = split.items.filter((i) => i.amount > 0);
      for (const i of lines) referenced.push(...i.members);
      if (lines.length === 0) issues.push({ code: "items-empty", message: "Add at least one receipt line with an amount." });
      else if (lines.some((i) => i.members.length === 0)) {
        issues.push({ code: "items-unassigned", message: "Every receipt line needs at least one person." });
      }
      const diff = entry.amount - itemizedTotal(split);
      if (lines.length > 0 && diff !== 0) {
        issues.push({ code: "items-sum", message: "Lines, tax and tip do not add up to the total.", diff });
      }
      break;
    }
  }
  if (entry.kind === "transfer" && payers.length === 1 && split.type === "exact") {
    const to = Object.keys(split.amounts).filter((id) => split.amounts[id] > 0);
    if (to.length === 1 && to[0] === payers[0].memberId) {
      issues.push({ code: "transfer-same", message: "Choose two different people." });
    }
  }
  if (referenced.some((id) => !known.has(id))) {
    issues.push({ code: "unknown-member", message: "This entry mentions someone who is not in the group." });
  }
  return issues;
}

export type RemainderFix = {
  values: Amounts;
  /** blank: the remainder went to the people who had nothing; spread: shared by everyone; scale: reduced in proportion. */
  how: "blank" | "spread" | "scale";
  targets: string[];
};

/**
 * One-tap fix for figures that do not add up to `total`.
 *  - Something is left over and some people have nothing yet: they share the remainder equally.
 *  - Something is left over and everyone already has a figure: the remainder is spread equally.
 *  - Too much was assigned: every figure is scaled down in proportion.
 * `ids` are the people who may receive a figure, in display order.
 */
export function fixRemainder(values: Amounts, ids: string[], total: number, seed = 0): RemainderFix | null {
  if (ids.length === 0 || total <= 0) return null;
  const current = ids.map((id) => Math.max(0, values[id] ?? 0));
  const diff = total - current.reduce((a, b) => a + b, 0);
  if (diff === 0) return null;
  if (diff < 0) {
    const scaled = allocate(total, current, seed);
    return { values: fromArrays(ids, scaled), how: "scale", targets: ids.filter((_, i) => current[i] > 0) };
  }
  const blank = ids.filter((_, i) => current[i] === 0);
  const targets = blank.length > 0 ? blank : ids;
  const extra = allocate(diff, targets.map(() => 1), seed);
  const out: Amounts = {};
  ids.forEach((id, i) => (out[id] = current[i]));
  targets.forEach((id, i) => (out[id] += extra[i]));
  for (const id of ids) if (out[id] === 0) delete out[id];
  return { values: out, how: blank.length > 0 ? "blank" : "spread", targets };
}

/** Total of a group's balances that are owed (equals the total that is due). */
export function totalOutstanding(balances: Balances): number {
  return Object.values(balances).reduce((a, v) => a + (v > 0 ? v : 0), 0);
}
