import { addDays, addMonths, daysBetween } from "./dates";
import type { Entry, Every, Group, Repeat } from "./types";

/** More than this is not added at one go. A weekly expense needs almost ten years for it. */
export const MOST_AT_ONCE = 500;

export const EVERY: readonly Every[] = ["week", "fortnight", "month", "year"];

/** The day of the nth repetition, counted from the first one: the 31st stays the 31st wherever a month has one. */
function nth(anchor: string, every: Every, n: number): string {
  if (every === "week") return addDays(anchor, 7 * n);
  if (every === "fortnight") return addDays(anchor, 14 * n);
  return addMonths(anchor, (every === "year" ? 12 : 1) * n);
}

/** Every day on which the rule adds an entry, from the first one up to and including `today`. */
export function dueDays(rule: Pick<Repeat, "anchor" | "every" | "from" | "until">, today: string): string[] {
  const last = rule.until && rule.until < today ? rule.until : today;
  const days: string[] = [];
  // Skips ahead, so that a rule from years ago does not start counting at its first day.
  const length = { week: 7, fortnight: 14, month: 31, year: 366 }[rule.every];
  for (let n = Math.max(0, Math.floor(daysBetween(rule.anchor, rule.from) / length) - 1); days.length < MOST_AT_ONCE; n += 1) {
    const day = nth(rule.anchor, rule.every, n);
    if (day > last) break;
    if (day >= rule.from) days.push(day);
  }
  return days;
}

/** The next day after `today` on which an entry will be added, or null when the rule has ended. */
export function nextDay(rule: Pick<Repeat, "anchor" | "every" | "from" | "until">, today: string): string | null {
  const length = { week: 7, fortnight: 14, month: 31, year: 366 }[rule.every];
  for (let n = Math.max(0, Math.floor(daysBetween(rule.anchor, today) / length) - 1); ; n += 1) {
    const day = nth(rule.anchor, rule.every, n);
    if (rule.until && day > rule.until) return null;
    if (day > today && day >= rule.from) return day;
  }
}

/**
 * The id of the entry for one day. It is the same on every device, so two people who both open the group do not
 * end up with the rent twice when they merge, and a deleted one stays deleted.
 */
export const entryIdOf = (ruleId: string, day: string): string => `r-${ruleId}-${day.replaceAll("-", "")}`;

/** The rule an entry was made by, if any. */
export const ruleIdOf = (entryId: string): string | null => /^r-(.+)-\d{8}$/.exec(entryId)?.[1] ?? null;

/** Adds the entries that have come due. Returns the same group when there are none. */
export function addDue(group: Group, today: string, now: number = Date.now()): { group: Group; added: Entry[] } {
  const known = new Set(group.entries.map((entry) => entry.id));
  const added: Entry[] = [];
  for (const rule of group.repeats ?? []) {
    for (const day of dueDays(rule, today)) {
      const id = entryIdOf(rule.id, day);
      if (known.has(id) || group.deleted[id] !== undefined) continue;
      added.push({ ...structuredClone(rule.entry), id, date: day, createdAt: now + added.length, updatedAt: rule.updatedAt });
    }
  }
  return added.length ? { group: { ...group, entries: [...group.entries, ...added], updatedAt: now }, added } : { group, added };
}

/** The part of an entry that a rule repeats. */
export function templateOf(entry: Entry): Repeat["entry"] {
  const { kind, description, amount, currency, rate, category, payers, split, note } = entry;
  return structuredClone({ kind, description, amount, currency, rate, category, payers, split, ...(note ? { note } : {}) });
}
