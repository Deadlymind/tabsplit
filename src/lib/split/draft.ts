import { t } from "../../i18n";
import { guessCategory } from "./categories";
import { type Issue, itemizedTotal, validateEntry } from "./compute";
import { addDays, isDay, isLikelyDay } from "./dates";
import { newId, today } from "./ids";
import { allocate, decimalMark, parseRate, sameFigures } from "./money";
import type { QuickEntry } from "./quick-entry";
import { addDue, nextDay, ruleIdOf, templateOf } from "./repeat";
import type { Entry, EntryKind, Every, Group, ItemLine, Repeat, Split, SplitType } from "./types";

/**
 * The entry form edits a draft that remembers what was typed for every way to split, so switching between "equally"
 * and "by amounts" and back loses nothing.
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
  /** A repayment with several people on one side, from another app: it stays as it is until somebody is chosen. */
  party: Pick<Entry, "payers" | "split"> | null;
  splitType: SplitType;
  equalMembers: string[];
  exact: Record<string, number>;
  percents: Record<string, number>;
  shares: Record<string, number>;
  items: ItemLine[];
  tax: number;
  tip: number;
  /** Empty for an entry that does not come back. */
  every: Every | "";
  until: string;
  createdAt: number;
};

const newest = (entries: readonly Entry[]) => entries.reduce<Entry | undefined>((best, entry) => (!best || entry.createdAt > best.createdAt ? entry : best), undefined);

/** Whoever paid most recently is the likeliest to be paying again. */
function lastPayer(group: Group): string {
  const id = newest(group.entries.filter((entry) => entry.kind === "expense" && entry.payers.length > 0))?.payers[0]?.memberId;
  return id && group.members.some((member) => member.id === id) ? id : (group.members[0]?.id ?? "");
}

export const rateText = (rate: number, mark = decimalMark()): string => String(rate).replace(".", mark);

/** The rate that was used for this currency last, as text for the field. Empty when it is new to the group. */
export function lastRate(group: Pick<Group, "entries" | "currency">, currency: string): string {
  if (currency === group.currency) return "";
  const entry = newest(group.entries.filter((one) => one.currency === currency));
  return entry ? rateText(entry.rate) : "";
}

/** What this group filed the same words under before, or a guess from the words. */
export function likelyCategory(group: Pick<Group, "entries">, description: string): string {
  const key = description.trim().toLowerCase();
  const before = key ? newest(group.entries.filter((entry) => entry.kind !== "transfer" && entry.description.trim().toLowerCase() === key)) : undefined;
  return before?.category ?? guessCategory(description);
}

export function newDraft(group: Group, kind: EntryKind = "expense", patch: Partial<Draft> = {}): Draft {
  const ids = group.members.map((member) => member.id);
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
    party: null,
    splitType: "equal",
    equalMembers: ids,
    exact: {},
    percents: {},
    shares: Object.fromEntries(ids.map((id) => [id, 100])),
    items: [{ id: newId(), name: "", amount: 0, members: [] }],
    tax: 0,
    tip: 0,
    every: "",
    until: "",
    createdAt: Date.now(),
    ...patch,
  };
  // A patch can move the payer onto the default recipient; a transfer to yourself is never meant.
  if (draft.toId === draft.payerId) draft.toId = ids.find((id) => id !== draft.payerId) ?? "";
  return draft;
}

/** The rule that made an entry, if there is one and it is still in force. */
export const ruleOf = (group: Pick<Group, "repeats">, entryId: string): Repeat | undefined => {
  const id = ruleIdOf(entryId);
  return id === null ? undefined : group.repeats?.find((rule) => rule.id === id);
};

export function draftFromEntry(entry: Entry, group: Group): Draft {
  const base = newDraft(group, entry.kind);
  const rule = ruleOf(group, entry.id);
  const s = entry.split;
  const transfer = entry.kind === "transfer";
  const payers = entry.payers.filter((payer) => payer.amount > 0);
  const recipients = s.type === "exact" ? Object.keys(s.amounts).filter((id) => s.amounts[id] > 0) : [];
  return {
    ...base,
    id: entry.id,
    isNew: false,
    description: entry.description,
    amount: entry.amount,
    currency: entry.currency,
    rate: entry.currency === group.currency ? "" : rateText(entry.rate),
    date: entry.date,
    category: entry.category,
    categoryChosen: true,
    note: entry.note ?? "",
    payerMode: !transfer && payers.length > 1 ? "multi" : "single",
    payerId: payers[0]?.memberId ?? base.payerId,
    payerAmounts: Object.fromEntries(payers.map((payer) => [payer.memberId, payer.amount])),
    toId: transfer ? (recipients[0] ?? base.toId) : base.toId,
    party: transfer && (payers.length > 1 || recipients.length !== 1) ? { payers, split: s } : null,
    splitType: transfer ? "equal" : s.type,
    equalMembers: s.type === "equal" ? [...s.members] : base.equalMembers,
    exact: s.type === "exact" && !transfer ? { ...s.amounts } : {},
    percents: s.type === "percent" ? { ...s.percents } : {},
    shares: s.type === "shares" ? { ...s.shares } : base.shares,
    items: s.type === "itemized" ? s.items.map((item) => ({ ...item, members: [...item.members] })) : base.items,
    tax: s.type === "itemized" ? s.tax : 0,
    tip: s.type === "itemized" ? s.tip : 0,
    every: rule?.every ?? "",
    until: rule?.until ?? "",
    createdAt: entry.createdAt,
  };
}

/** A copy with today's date, ready to be changed. */
export const draftFromCopy = (entry: Entry, group: Group): Draft => ({ ...draftFromEntry(entry, group), id: newId(), isNew: true, date: today(), every: "", until: "", createdAt: Date.now() });

/** What was read from one line, with the usual guesses for the rest. */
export function draftFromQuick(quick: QuickEntry, group: Group): Draft {
  const amount = quick.amount ?? 0;
  const base = newDraft(group, quick.kind);
  const paid = allocate(amount, quick.payers.map(() => 1));
  const ids = group.members.map((member) => member.id);
  const payerId = quick.payers[0] ?? base.payerId;
  // "With Tom" and "for all but me" are about whoever paid, also when that is a guess.
  const people = quick.payerToo === null ? quick.people : ids.filter((id) => (id === payerId ? quick.payerToo : (quick.people?.includes(id) ?? !quick.payerToo)));
  return newDraft(group, quick.kind, {
    description: quick.description,
    amount,
    currency: quick.currency,
    rate: lastRate(group, quick.currency),
    category: likelyCategory(group, quick.description),
    payerId,
    payerMode: quick.kind !== "transfer" && quick.payers.length > 1 ? "multi" : "single",
    payerAmounts: Object.fromEntries(quick.payers.map((id, i) => [id, paid[i]])),
    ...(quick.to ? { toId: quick.to } : {}),
    ...(quick.day ? { date: quick.day } : {}),
    ...(people ? { equalMembers: people } : {}),
    ...(quick.weights ? { splitType: "shares" as const, shares: Object.fromEntries((people ?? ids).map((id) => [id, (quick.weights?.[id] ?? 1) * 100])) } : {}),
    every: quick.kind === "transfer" ? "" : (quick.every ?? ""),
  });
}

/** The same figures in another currency. */
export function inCurrency(d: Draft, currency: string): Draft {
  const move = (value: number) => sameFigures(value, d.currency, currency);
  const each = (values: Record<string, number>) => Object.fromEntries(Object.entries(values).map(([id, value]) => [id, move(value)]));
  return { ...d, currency, amount: move(d.amount), tax: move(d.tax), tip: move(d.tip), payerAmounts: each(d.payerAmounts), exact: each(d.exact), items: d.items.map((item) => ({ ...item, amount: move(item.amount) })) };
}

/** The amount the draft stands for: typed, or the sum of the bill in itemised mode. */
export function draftAmount(d: Draft): number {
  if (d.kind !== "transfer" && d.splitType === "itemized") return itemizedTotal({ type: "itemized", items: d.items, tax: d.tax, tip: d.tip });
  return d.amount;
}

const positive = (values: Record<string, number>) => Object.fromEntries(Object.entries(values).filter(([, value]) => value > 0));

export function entryFromDraft(d: Draft, group: Group, now: number = Date.now()): Entry {
  const amount = draftAmount(d);
  const known = new Set(group.members.map((member) => member.id));
  const keep = (values: Record<string, number>) => positive(Object.fromEntries(Object.entries(values).filter(([id]) => known.has(id))));
  let split: Split;
  let payers = d.payerId ? [{ memberId: d.payerId, amount }] : [];
  if (d.kind === "transfer") {
    split = { type: "exact", amounts: d.toId ? { [d.toId]: amount } : {} };
    if (d.party) {
      const scaled = allocate(amount, d.party.payers.map((payer) => payer.amount));
      payers = d.party.payers.map((payer, i) => ({ ...payer, amount: scaled[i] }));
      split = d.party.split;
      if (split.type === "exact") {
        const ids = Object.keys(split.amounts);
        const parts = allocate(amount, Object.values(split.amounts));
        split = { type: "exact", amounts: Object.fromEntries(ids.map((id, i) => [id, parts[i]])) };
      }
    }
  } else {
    if (d.payerMode === "multi") payers = Object.entries(keep(d.payerAmounts)).map(([memberId, paid]) => ({ memberId, amount: paid }));
    switch (d.splitType) {
      case "equal":
        split = { type: "equal", members: group.members.map((member) => member.id).filter((id) => d.equalMembers.includes(id)) };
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
          items: d.items.filter((item) => item.amount > 0 || item.name.trim() !== "").map((item) => ({ ...item, name: item.name.trim(), members: item.members.filter((id) => known.has(id)) })),
          tax: d.tax,
          tip: d.tip,
        };
        break;
    }
  }
  const note = d.note.trim();
  return {
    id: d.id,
    kind: d.kind,
    description: d.description.trim() || t(d.kind === "transfer" ? "Repayment" : d.kind === "income" ? "Refund" : "Expense"),
    amount,
    currency: d.currency,
    // Zero is refused by validateEntry, which then asks for the rate.
    rate: d.currency === group.currency ? 1 : (parseRate(d.rate) ?? 0),
    // A date the browser let through with a five-digit year is refused on load and takes the group with it.
    date: isDay(d.date) ? d.date : today(),
    category: d.kind === "transfer" ? "other" : d.category,
    payers,
    split,
    ...(note ? { note } : {}),
    createdAt: d.createdAt,
    updatedAt: now,
  };
}

/** What keeps a draft from being saved: sums that do not add up, and days that are missing or cannot be meant. */
export function draftIssues(d: Draft, group: Group): Issue[] {
  const issues = validateEntry(entryFromDraft(d, group), group);
  const begins = d.every !== "" && d.kind !== "transfer" && !ruleOf(group, d.id);
  if (!isLikelyDay(d.date)) issues.push({ code: "date", message: "Choose a date." });
  // The rule adds the entry itself: with an end before the first day there would be no entry at all.
  else if (begins && d.until && !(isLikelyDay(d.until) && d.until >= d.date)) issues.push({ code: "until", message: "The last day lies before the first one. Choose a later one." });
  return issues;
}

/** The rule for an entry that comes back. Its first entry is the one that is on the page. */
export function repeatFrom(entry: Entry, every: Every, until = "", now: number = Date.now()): Repeat {
  return { id: newId(), every, anchor: entry.date, from: entry.date, ...(isDay(until) ? { until } : {}), entry: templateOf(entry), createdAt: now, updatedAt: now };
}

export type Saved = {
  group: Group;
  /** The first day an entry will come of the rule, when none has yet. */
  first: string | null;
};

/**
 * What saving the form does to the group: a plain entry, an entry that begins to come back, or a change of the rule
 * an entry came from. With `forAll` the ones to come get the changes too; those already there stay as they are.
 */
export function saveDraft(group: Group, d: Draft, { forAll = false, day = today(), now = Date.now() }: { forAll?: boolean; day?: string; now?: number } = {}): Saved {
  const entry = entryFromDraft(d, group, now);
  const known = group.entries.some((one) => one.id === entry.id);
  const deleted = Object.fromEntries(Object.entries(group.deleted).filter(([id]) => id !== entry.id));
  const plain: Group = { ...group, deleted, updatedAt: now, entries: known ? group.entries.map((one) => (one.id === entry.id ? entry : one)) : [...group.entries, entry] };
  const rule = ruleOf(group, entry.id);
  const every = entry.kind === "transfer" ? "" : d.every;

  if (rule) {
    if (!every) return { group: { ...plain, deleted: { ...deleted, [rule.id]: now }, repeats: plain.repeats?.filter((one) => one.id !== rule.id) }, first: null };
    const until = isDay(d.until) ? d.until : undefined;
    if (!forAll && every === rule.every && until === rule.until) return { group: plain, first: null };
    const rest = { ...rule };
    delete rest.until;
    // With another rhythm or another day it counts from this entry on, and never touches a day that has passed.
    const moved = every !== rule.every || (forAll && entry.date !== group.entries.find((one) => one.id === entry.id)?.date);
    const next: Repeat = {
      ...rest,
      ...(until ? { until } : {}),
      ...(moved ? { every, anchor: entry.date, from: addDays(day > entry.date ? day : entry.date, 1) } : {}),
      ...(forAll ? { entry: templateOf(entry) } : {}),
      updatedAt: now,
    };
    return { group: addDue({ ...plain, repeats: plain.repeats?.map((one) => (one.id === rule.id ? next : one)) }, day, now).group, first: null };
  }
  if (!every) return { group: plain, first: null };
  const made = repeatFrom(entry, every, d.until, now);
  // The rule adds the entry itself, under an id that is the same on every device.
  const { group: next, added } = addDue({ ...plain, entries: plain.entries.filter((one) => one.id !== entry.id), repeats: [...(plain.repeats ?? []), made] }, day, now);
  return { group: known ? { ...next, deleted: { ...next.deleted, [entry.id]: now } } : next, first: added.length ? null : nextDay(made, day) };
}
