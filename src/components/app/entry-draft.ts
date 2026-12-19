import { itemizedTotal } from "@/lib/split/compute";
import { newId, today } from "@/lib/split/ids";
import type { Entry, EntryKind, Group, ItemLine, Split, SplitType } from "@/lib/split/types";

/**
 * The expense form edits a draft that remembers what was typed for every split type, so
 * switching between "equally" and "by amounts" and back loses nothing.
 */
export type Draft = {
  id: string;
  isNew: boolean;
  kind: EntryKind;
  description: string;
  amount: number;
  currency: string;
  /** Text of the exchange rate field. */
  rate: string;
  date: string;
  category: string;
  /** False until the person picks a category themselves; until then it follows the description. */
  categoryChosen: boolean;
  note: string;
  payerMode: "single" | "multi";
  payerId: string;
  payerAmounts: Record<string, number>;
  /** Transfer recipient. */
  toId: string;
  splitType: SplitType;
  equalMembers: string[];
  exact: Record<string, number>;
  percents: Record<string, number>;
  shares: Record<string, number>;
  items: ItemLine[];
  tax: number;
  tip: number;
  createdAt: number;
};

/** Whoever paid most recently is the likeliest to be paying again. */
function lastPayer(group: Group): string {
  let best: Entry | undefined;
  for (const e of group.entries) {
    if (e.kind === "expense" && e.payers.length > 0 && (!best || e.createdAt > best.createdAt)) best = e;
  }
  const id = best?.payers[0]?.memberId;
  return id && group.members.some((m) => m.id === id) ? id : (group.members[0]?.id ?? "");
}

export function newDraft(group: Group, kind: EntryKind = "expense", patch: Partial<Draft> = {}): Draft {
  const ids = group.members.map((m) => m.id);
  const payerId = lastPayer(group);
  const draft: Draft = {
    id: newId(),
    isNew: true,
    kind,
    description: "",
    amount: 0,
    currency: group.currency,
    rate: "",
    date: today(),
    category: "other",
    categoryChosen: false,
    note: "",
    payerMode: "single",
    payerId,
    payerAmounts: {},
    toId: ids.find((id) => id !== payerId) ?? "",
    splitType: "equal",
    equalMembers: ids,
    exact: {},
    percents: {},
    shares: Object.fromEntries(ids.map((id) => [id, 100])),
    items: [{ id: newId(), name: "", amount: 0, members: [] }],
    tax: 0,
    tip: 0,
    createdAt: Date.now(),
    ...patch,
  };
  // A patch can move the payer onto the default recipient; a transfer to yourself is never meant.
  if (draft.toId === draft.payerId) draft.toId = ids.find((id) => id !== draft.payerId) ?? "";
  return draft;
}

export function draftFromEntry(entry: Entry, group: Group): Draft {
  const base = newDraft(group, entry.kind);
  const s = entry.split;
  const payers = entry.payers.filter((p) => p.amount > 0);
  return {
    ...base,
    id: entry.id,
    isNew: false,
    description: entry.description,
    amount: entry.amount,
    currency: entry.currency,
    rate: entry.currency === group.currency ? "" : String(entry.rate),
    date: entry.date,
    category: entry.category,
    categoryChosen: true,
    note: entry.note ?? "",
    payerMode: payers.length > 1 ? "multi" : "single",
    payerId: payers[0]?.memberId ?? base.payerId,
    payerAmounts: Object.fromEntries(payers.map((p) => [p.memberId, p.amount])),
    toId: entry.kind === "transfer" && s.type === "exact" ? (Object.keys(s.amounts)[0] ?? base.toId) : base.toId,
    splitType: entry.kind === "transfer" ? "equal" : s.type,
    equalMembers: s.type === "equal" ? [...s.members] : base.equalMembers,
    exact: s.type === "exact" && entry.kind !== "transfer" ? { ...s.amounts } : {},
    percents: s.type === "percent" ? { ...s.percents } : {},
    shares: s.type === "shares" ? { ...s.shares } : base.shares,
    items: s.type === "itemized" ? s.items.map((i) => ({ ...i, members: [...i.members] })) : base.items,
    tax: s.type === "itemized" ? s.tax : 0,
    tip: s.type === "itemized" ? s.tip : 0,
    createdAt: entry.createdAt,
  };
}

/** The amount the draft stands for: typed, or the sum of the receipt in itemised mode. */
export function draftAmount(d: Draft): number {
  if (d.kind !== "transfer" && d.splitType === "itemized") {
    return itemizedTotal({ type: "itemized", items: d.items, tax: d.tax, tip: d.tip });
  }
  return d.amount;
}

function positive(values: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v > 0));
}

export function entryFromDraft(d: Draft, group: Group, now: number = Date.now()): Entry {
  const amount = draftAmount(d);
  const known = new Set(group.members.map((m) => m.id));
  const keep = (values: Record<string, number>) => positive(Object.fromEntries(Object.entries(values).filter(([id]) => known.has(id))));
  let split: Split;
  if (d.kind === "transfer") {
    split = { type: "exact", amounts: d.toId ? { [d.toId]: amount } : {} };
  } else {
    switch (d.splitType) {
      case "equal":
        split = { type: "equal", members: group.members.map((m) => m.id).filter((id) => d.equalMembers.includes(id)) };
        break;
      case "exact":
        split = { type: "exact", amounts: keep(d.exact) };
        break;
      case "percent":
        split = { type: "percent", percents: keep(d.percents) };
        break;
      case "shares":
        split = { type: "shares", shares: keep(d.shares) };
        break;
      case "itemized":
        split = {
          type: "itemized",
          items: d.items
            .filter((i) => i.amount > 0 || i.name.trim() !== "")
            .map((i) => ({ ...i, name: i.name.trim(), members: i.members.filter((id) => known.has(id)) })),
          tax: d.tax,
          tip: d.tip,
        };
        break;
    }
  }
  const multi = d.kind !== "transfer" && d.payerMode === "multi";
  const payers = multi
    ? Object.entries(keep(d.payerAmounts)).map(([memberId, paid]) => ({ memberId, amount: paid }))
    : d.payerId
      ? [{ memberId: d.payerId, amount }]
      : [];
  const sameCurrency = d.currency === group.currency;
  const rate = sameCurrency ? 1 : Number(d.rate.replace(",", "."));
  const fallback = d.kind === "transfer" ? "Repayment" : d.kind === "income" ? "Refund" : "Expense";
  const entry: Entry = {
    id: d.id,
    kind: d.kind,
    description: d.description.trim() || fallback,
    amount,
    currency: d.currency,
    rate: Number.isFinite(rate) ? rate : 0,
    // A date the browser let through with a five-digit year is refused on load and takes the group with it.
    date: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : today(),
    category: d.kind === "transfer" ? "other" : d.category,
    payers,
    split,
    createdAt: d.createdAt,
    updatedAt: now,
  };
  const note = d.note.trim();
  if (note) entry.note = note;
  return entry;
}

const KEYWORDS: [string, RegExp][] = [
  ["groceries", /grocer|supermarket|market|aldi|lidl|tesco|costco/i],
  ["food", /dinner|lunch|breakfast|brunch|restaurant|pizza|coffee|cafe|café|bar\b|drinks|beer|wine|snack|takeaway|sushi|burger|meal|food/i],
  ["utilities", /electric|water bill|internet|wifi|wi-fi|broadband|phone bill|heating|utilit|council tax|gas bill|energy/i],
  ["transport", /taxi|uber|lyft|bolt|train|bus|metro|tram|fuel|petrol|gas\b|parking|toll|flight|ferry|car\b|hire car|rental car/i],
  ["lodging", /hotel|hostel|airbnb|apartment|cabin|villa|accommodation|lodging|campsite/i],
  ["rent", /\brent\b|deposit|landlord/i],
  ["fun", /ticket|cinema|movie|concert|museum|show|festival|club|game|bowling|tour|lesson|surf|ski/i],
  ["shopping", /shopping|gift|present|clothes|furniture|ikea|amazon/i],
  ["health", /pharmacy|chemist|doctor|medicine|dentist|health/i],
];

/** A first guess at the category from the words in the description. */
export function guessCategory(description: string): string {
  for (const [id, pattern] of KEYWORDS) if (pattern.test(description)) return id;
  return "other";
}
