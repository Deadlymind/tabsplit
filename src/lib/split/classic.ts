import { markOf } from "@/kit/classic";
import { t } from "../../i18n";
import { withCurrency } from "./budget";
import { SAMPLE_GROUP_ID, sampleGroup } from "./sample";
import { canMerge, mergeGroups, sanitizeGroup } from "./share";
import { memberInUse } from "./stats";
import type { Entry, Group } from "./types";

// The groups of the classic design. What is new over there comes over entry by entry, the way two copies of a group are
// merged. But here it is known what the group looked like over there the last time, so it is clear on which side
// something has changed.

/** A group of the classic design as it was at the last look. */
type Known = Pick<Group, "name" | "emoji" | "color" | "currency"> & {
  /** Of everything, to see at a glance that nothing has changed. */
  mark: string;
  people: Record<string, string>;
  /** When each entry was last changed. */
  entries: Record<string, number>;
  /** And when those that were gone were deleted. */
  gone: Record<string, number>;
};
export type Seen = {
  mark: string;
  groups: Record<string, Known>;
  damaged: string[];
  /** What both designs have changed, by name, until somebody has been told. */
  both: string[];
};
export const NOTHING_SEEN: Seen = { mark: "", groups: {}, damaged: [], both: [] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** What this design has noted at the last look, from the text it is stored as. */
export function seenOf(text: string | null): Seen {
  try {
    const seen: unknown = JSON.parse(text ?? "");
    if (isRecord(seen) && typeof seen.mark === "string" && isRecord(seen.groups) && Array.isArray(seen.damaged) && Array.isArray(seen.both)) return seen as Seen;
  } catch {
    // Then it is the first look.
  }
  return NOTHING_SEEN;
}

/** The groups of the classic design from the text it stores, and what of it cannot be read. */
export function readClassic(text: string): { groups: Group[]; damaged: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (!isRecord(data)) return { groups: [], damaged: [text] };
  const groups = new Map<string, Group>();
  const damaged: string[] = [];
  const read = (value: () => unknown, kept: string) => {
    try {
      const group = sanitizeGroup(value(), 0, true);
      if (!groups.has(group.id)) groups.set(group.id, group);
    } catch {
      damaged.push(kept);
    }
  };
  for (const group of Array.isArray(data.groups) ? data.groups : []) read(() => group, String(JSON.stringify(group)));
  // What it could not read itself, this design may be able to.
  for (const kept of Array.isArray(data.unreadable) ? data.unreadable : []) if (typeof kept === "string") read(() => JSON.parse(kept), kept);
  return { groups: [...groups.values()], damaged };
}

const knownOf = (group: Group): Known => ({
  mark: markOf(JSON.stringify(group)),
  name: group.name,
  emoji: group.emoji,
  color: group.color,
  currency: group.currency,
  people: Object.fromEntries(group.members.map((member) => [member.id, member.name])),
  entries: Object.fromEntries(group.entries.map((entry) => [entry.id, entry.updatedAt])),
  gone: group.deleted,
});

/** The classic design stores its example as soon as somebody looks at it. As long as nobody has touched it, it is not theirs. */
const isExample = (group: Group): boolean =>
  group.id === SAMPLE_GROUP_ID && JSON.stringify(group) === JSON.stringify(sanitizeGroup({ ...sampleGroup(group.updatedAt), color: group.color }, 0, true));

const sameEntry = (a: Entry, b: Entry): boolean => JSON.stringify({ ...a, createdAt: 0, updatedAt: 0 }) === JSON.stringify({ ...b, createdAt: 0, updatedAt: 0 });
/** Changed on one side only: that one. On both: what the later copy says. */
const choose = (here: string, there: string, was: string | undefined, later: string): string => (there === was ? here : here === was ? there : later);

type Joined = {
  group: Group;
  /** The same, but where both designs have changed an entry it stays as it was here. */
  mine: Group;
  /** What those entries are called. */
  both: string[];
};

/** One group that is in both designs and has changed over there. */
function join(stored: Group, there: Group, before: Known | undefined, now: number): Joined {
  const own = new Map(sanitizeGroup(stored, 0, true).entries.map((entry) => [entry.id, entry]));
  const theirs = new Map(there.entries.map((entry) => [entry.id, entry]));
  // A deletion that came from there and was taken back there is none any more.
  const here = { ...stored, deleted: Object.fromEntries(Object.entries(stored.deleted).filter(([id, at]) => !theirs.has(id) || before?.gone[id] !== at)) };
  const was = (id: string): number | undefined => (before && Object.hasOwn(before.entries, id) ? before.entries[id] : undefined);
  const changed = there.entries.filter((entry) => entry.updatedAt !== was(entry.id));
  // An entry that was gone at the last look has been dealt with.
  const gone = Object.keys(there.deleted).filter((id) => !theirs.has(id) && (!before || was(id) !== undefined));
  const both = new Set([
    ...changed.filter((entry) => {
      const mine = own.get(entry.id);
      if (mine) return mine.updatedAt !== was(entry.id) && !sameEntry(mine, entry);
      const deletedAt = here.deleted[entry.id];
      return deletedAt !== undefined && (before !== undefined || entry.updatedAt > deletedAt);
    }),
    ...gone.flatMap((id) => own.get(id) ?? []).filter((mine) => mine.updatedAt !== was(mine.id)),
  ]);
  const twice = new Set([...both].map((entry) => entry.id));

  const merge = (without: ReadonlySet<string>): Group => {
    const deleted = Object.fromEntries(gone.filter((id) => !without.has(id)).map((id) => [id, there.deleted[id]]));
    const merged = mergeGroups(here, { ...there, entries: changed.filter((entry) => !without.has(entry.id)), deleted }, now);
    const names = [here, there].map((group) => new Map(group.members.map((member) => [member.id, member.name])));
    const members = merged.members
      .filter(({ id }) => !before || names[1].has(id) || !Object.hasOwn(before.people, id) || memberInUse(merged, id))
      .map((member) => {
        const [mine, other] = names.map((map) => map.get(member.id));
        return mine === undefined || other === undefined ? member : { ...member, name: choose(mine, other, before?.people[member.id], member.name) };
      });
    const details = { name: "", emoji: "", color: "" };
    for (const key of ["name", "emoji", "color"] as const) details[key] = choose(here[key], there[key], before?.[key], merged[key]);
    // An empty group can still change its currency.
    const currency = here.entries.length || there.entries.length ? merged.currency : choose(here.currency, there.currency, before?.currency, there.updatedAt > here.updatedAt ? there.currency : here.currency);
    const group = { ...withCurrency(merged, currency), ...details, members };
    return JSON.stringify({ ...group, updatedAt: 0 }) === JSON.stringify({ ...stored, updatedAt: 0 }) ? stored : group;
  };
  const group = merge(new Set());
  // By the name that is in the list now.
  const names = [...both].map((entry) => (group.entries.find(({ id }) => id === entry.id) ?? entry).description);
  return { group, mine: twice.size ? merge(twice) : group, both: [...new Set(names)] };
}

export type TakenOver = {
  groups: Group[];
  /** The same without the changes over there to what has changed here as well. */
  mine: Group[];
  /** What both designs have changed. The later change counts. */
  both: string[];
  /** The text of what cannot be read and was not met before. */
  damaged: string[];
  seen: Seen;
};

/**
 * Takes over what is new in the classic design: groups, entries, people and names. What was deleted here does not come
 * back, unless somebody goes on with it over there. Null when nothing has changed since the last look.
 */
export function takeClassic(groups: readonly Group[], seen: Seen, text: string, now: number = Date.now()): TakenOver | null {
  const mark = markOf(text);
  if (mark === seen.mark) return null;
  const there = readClassic(text);
  const result = [...groups];
  const mine = [...groups];
  const fresh: Group[] = [];
  const both: string[] = [];
  const known: Seen["groups"] = {};
  for (const group of there.groups) {
    const before = Object.hasOwn(seen.groups, group.id) ? seen.groups[group.id] : undefined;
    known[group.id] = knownOf(group);
    if (before?.mark === known[group.id].mark || isExample(group)) continue;
    let theirs = group;
    let at = result.findIndex(({ id }) => id === group.id);
    if (at >= 0 && !canMerge(result[at], group)) {
      // In two currencies they cannot be put together. Then both are here.
      theirs = { ...group, id: `classic-${group.id}`.slice(0, 40), name: `${group.name} ${t("(copy)")}` };
      at = result.findIndex(({ id }) => id === theirs.id);
    }
    if (at < 0) {
      fresh.push(theirs);
      continue;
    }
    if (!canMerge(result[at], theirs)) continue;
    const joined = join(result[at], theirs, before, now);
    result[at] = joined.group;
    mine[at] = joined.mine;
    both.push(...joined.both);
  }
  return {
    groups: [...fresh, ...result],
    mine: [...fresh, ...mine],
    both,
    damaged: there.damaged.filter((one) => !seen.damaged.includes(markOf(one))),
    seen: { mark, groups: known, damaged: there.damaged.map(markOf), both: [...new Set([...seen.both, ...both])] },
  };
}
