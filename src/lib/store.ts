"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { edited } from "@/kit/edits";
import { newId, today } from "@/lib/split/ids";
import { displayGroup, groupName } from "@/lib/split/presentation";
import { addDue } from "@/lib/split/repeat";
import { SAMPLE_GROUP_ID, sampleGroup } from "@/lib/split/sample";
import { mergeGroups, sanitizeGroup } from "@/lib/split/share";
import { mentions } from "@/lib/split/stats";
import type { Budget, Entry, Group, Member, Repeat } from "@/lib/split/types";

/**
 * Everything the app knows lives here and in localStorage, nowhere else.
 * The store is a plain module so that it can be read with useSyncExternalStore.
 */
const STORAGE_KEY = "tabsplit:v1";

/**
 * `unreadable` holds, as text, every group that was found in storage but could not be read. They are written
 * back with each save, so a group the app cannot show is never erased by the next change.
 */
type State = { groups: Group[]; unreadable: string[] };
type Words = () => string;
/** One step of the undo line: how it was before, and what was done. */
type Step = { before: State; what: Words; at: number; joins?: string };

const EMPTY: State = { groups: [], unreadable: [] };
const MAX_UNREADABLE = 20;
const MAX_STEPS = 100;
/** Changes that belong together, such as the letters of a name, become one step within this time. */
const JOINED = 900;

let state: State = EMPTY;
let loaded = false;
/** The text this page last read or wrote, to notice when another page has written since. */
let known: string | null = null;
let stored = true;
let past: Step[] = [];
let future: Step[] = [];
let saveFailed: ((message: string) => void) | null = null;
let loadProblem: ((count: number) => void) | null = null;
/** Unreadable groups found before the UI was ready to say so. */
let unreported = 0;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

function rawText(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function read(): State {
  const raw = rawText();
  known = raw;
  if (!raw) return EMPTY;
  let data: { groups?: unknown; unreadable?: unknown };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    data = parsed as { groups?: unknown; unreadable?: unknown };
  } catch {
    // Not readable at all: the text itself is kept.
    return setAside({ groups: [], unreadable: [] }, [raw]);
  }
  const groups: Group[] = [];
  const fresh: string[] = [];
  for (const g of Array.isArray(data.groups) ? data.groups : []) {
    try {
      groups.push(sanitizeGroup(g, undefined, true));
    } catch {
      // A group that cannot be read is left out rather than breaking the others, and kept as it is.
      fresh.push(String(JSON.stringify(g)));
    }
  }
  const unreadable: string[] = [];
  for (const text of Array.isArray(data.unreadable) ? data.unreadable : []) {
    if (typeof text !== "string") continue;
    try {
      // A later version may be able to read what an earlier one could not: then the group comes back.
      const group = sanitizeGroup(JSON.parse(text), undefined, true);
      if (!groups.some((g) => g.id === group.id)) {
        groups.push(group);
        continue;
      }
    } catch {
      // Still unreadable.
    }
    unreadable.push(text);
  }
  return fresh.length > 0 ? setAside({ groups, unreadable }, fresh) : { groups, unreadable };
}

function write(next: State): boolean {
  const text = JSON.stringify(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, text);
    known = text;
    return true;
  } catch {
    return false;
  }
}

/** Moves newly found unreadable groups out of the list, saves that at once and tells the user. */
function setAside(found: State, fresh: string[]): State {
  const added = fresh.filter((text, i) => !found.unreadable.includes(text) && fresh.indexOf(text) === i);
  const next: State = { groups: found.groups, unreadable: [...found.unreadable, ...added].slice(-MAX_UNREADABLE) };
  // When storage is full or blocked, what is stored stays as it was and is found again on the next visit.
  write(next);
  if (added.length > 0) {
    if (loadProblem) loadProblem(added.length);
    else unreported += added.length;
  }
  return next;
}

/** Another page of the app has changed the groups. What could be undone here belongs to an older state. */
function adopt() {
  state = read();
  past = [];
  future = [];
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  state = read();
  window.addEventListener("storage", (event) => {
    // The key is null when everything of the site was cleared at once.
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    adopt();
    tell();
  });
  // A page the browser had put to sleep missed what happened in the meantime.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted || rawText() === known) return;
    adopt();
    tell();
  });
}

function keep(next: State) {
  state = next;
  stored = write(state);
  if (!stored) saveFailed?.("Could not save to this device. Storage may be full or blocked; export your groups to keep them.");
  tell();
}

type Change = (groups: Group[]) => Group[];
/** Makes one change, saves it, and remembers how it was before. */
function commit(change: Change, what: Words, joins?: string) {
  ensureLoaded();
  // Never write over what another page has saved a moment ago.
  if (stored && rawText() !== known) adopt();
  const next = change(state.groups);
  if (next === state.groups) return;
  const now = Date.now();
  const last = past.at(-1);
  if (joins && last?.joins === joins && now - last.at < JOINED) last.at = now;
  else past = [...past, { before: state, what, at: now, joins }].slice(-MAX_STEPS);
  future = [];
  keep({ groups: next, unreadable: state.unreadable });
  edited();
}

/** Goes one step back and says which one it was, or gives null when there is none. */
export function undo(): Words | null {
  const step = past.at(-1);
  if (!step) return null;
  past = past.slice(0, -1);
  future = [{ ...step, before: state, joins: undefined }, ...future];
  keep(step.before);
  edited();
  return step.what;
}

export function redo(): Words | null {
  const [step, ...rest] = future;
  if (!step) return null;
  future = rest;
  past = [...past, { ...step, before: state, joins: undefined }];
  keep(step.before);
  edited();
  return step.what;
}

function subscribe(listener: () => void) {
  ensureLoaded();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): State {
  ensureLoaded();
  return state;
}

const lastStep = () => past.at(-1);
const nextStep = () => future[0];
const none = () => undefined;
/** What the two buttons would do. Undefined when there is nothing to do. */
export function useTimeline(): { undo?: Words; redo?: Words } {
  return { undo: useSyncExternalStore(subscribe, lastStep, none)?.what, redo: useSyncExternalStore(subscribe, nextStep, none)?.what };
}

/** False while the last change could not be written into the storage of the browser. */
export const useStored = (): boolean => useSyncExternalStore(subscribe, () => stored, () => true);

/** Lets the UI show a message when the browser refuses to store data. */
export function onSaveFailed(handler: (message: string) => void) {
  saveFailed = handler;
}

/** Lets the UI say that a group stored on this device could not be read. Called with how many. */
export function onLoadProblem(handler: (count: number) => void) {
  loadProblem = handler;
  if (unreported > 0) {
    const count = unreported;
    unreported = 0;
    handler(count);
  }
}

/** The groups that could not be read, as the text that was found in storage. */
export function useUnreadable(): string[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY).unreadable;
}

/** Removes the kept data of unreadable groups for good. */
export function discardUnreadable() {
  keep({ groups: state.groups, unreadable: [] });
}

export function useGroups(): Group[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY).groups;
}

const noop = () => () => {};
/** False while the page is still the prerendered HTML, true once the browser has taken over. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

export function getGroups(): Group[] {
  return getSnapshot().groups;
}

let example: Group | null = null;
/** The sample group as it is before anybody touches it. It is only stored once something in it changes. */
const freshSample = (): Group => {
  example ??= sampleGroup();
  return example;
};

export function getGroup(id: string): Group | undefined {
  return getGroups().find((g) => g.id === id) ?? (id === SAMPLE_GROUP_ID ? freshSample() : undefined);
}

export function useGroup(id: string | null): Group | undefined {
  const groups = useGroups();
  if (!id) return undefined;
  return groups.find((g) => g.id === id) ?? (id === SAMPLE_GROUP_ID ? freshSample() : undefined);
}

function patchGroup(id: string, change: (g: Group) => Group, what: Words, joins?: string) {
  commit(
    (groups) => {
      const found = groups.find((g) => g.id === id);
      const group = found ?? (id === SAMPLE_GROUP_ID ? freshSample() : undefined);
      if (!group) return groups;
      const changed = change(group);
      if (changed === group) return groups;
      const next = { ...changed, updatedAt: Date.now() };
      return found ? groups.map((g) => (g.id === id ? next : g)) : [next, ...groups];
    },
    what,
    joins,
  );
}

export type GroupDraft = { name: string; currency: string; emoji: string; color: string; members: string[] };

/** Puts a finished group at the front, such as one that was laid out on the home page. */
export function addGroup(group: Group): Group {
  commit((groups) => [group, ...groups], () => t("{name} created", { name: group.name }));
  return group;
}

export function createGroup(draft: GroupDraft): Group {
  const now = Date.now();
  return addGroup({
    id: newId(),
    name: draft.name.trim() || t("Untitled group"),
    currency: draft.currency,
    emoji: draft.emoji,
    color: draft.color,
    members: draft.members.map((name) => ({ id: newId(), name })),
    entries: [],
    deleted: {},
    createdAt: now,
    updatedAt: now,
  });
}

export function updateGroup(id: string, patch: Partial<Pick<Group, "name" | "currency" | "emoji" | "color">>) {
  patchGroup(id, (g) => ({ ...g, ...patch }), () => t("Group updated"), `group ${id}`);
}

export function removeGroup(id: string) {
  const name = getGroup(id)?.name ?? "";
  commit((groups) => (groups.some((g) => g.id === id) ? groups.filter((g) => g.id !== id) : groups), () => t("Deleted “{name}”", { name }));
}

/** Everything goes, also what could not be read. It can be taken back until the page is closed. */
export function clearGroups() {
  const before = getSnapshot();
  if (!before.groups.length && !before.unreadable.length) return;
  past = [...past, { before, what: () => t("Cleared all groups"), at: Date.now() }].slice(-MAX_STEPS);
  future = [];
  state = EMPTY;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    known = null;
    stored = true;
  } catch {
    stored = false;
  }
  tell();
  edited();
}

export function addMember(groupId: string, name: string): Member {
  const member = { id: newId(), name: name.trim() };
  patchGroup(groupId, (g) => ({ ...g, members: [...g.members, member] }), () => t("{name} added", { name: member.name }));
  return member;
}

export function renameMember(groupId: string, memberId: string, name: string) {
  patchGroup(groupId, (g) => ({ ...g, members: g.members.map((m) => (m.id === memberId ? { ...m, name: name.trim() } : m)) }), () => t("Renamed to {name}", { name: name.trim() }));
}

/**
 * A member can only leave while no entry mentions them; otherwise past balances would change. A mention with
 * an amount of zero counts too: an entry that names someone outside the group cannot be read back.
 */
export function memberInUse(group: Group, memberId: string): boolean {
  return group.entries.some((e) => mentions(e, memberId)) || (group.repeats ?? []).some((rule) => mentions(rule.entry, memberId));
}

export function removeMember(groupId: string, memberId: string): Member | null {
  const group = getGroup(groupId);
  const member = group?.members.find((m) => m.id === memberId);
  if (!group || !member || memberInUse(group, memberId)) return null;
  patchGroup(groupId, (g) => ({ ...g, members: g.members.filter((m) => m.id !== memberId) }), () => t("{name} removed", { name: member.name }));
  return member;
}

const without = (deleted: Record<string, number>, id: string) => Object.fromEntries(Object.entries(deleted).filter(([key]) => key !== id));

/** Adds a new entry or replaces the one with the same id. */
export function saveEntry(groupId: string, entry: Entry, what: Words = () => t("Changes saved")) {
  patchGroup(
    groupId,
    (g) => {
      const exists = g.entries.some((e) => e.id === entry.id);
      return { ...g, deleted: without(g.deleted, entry.id), entries: exists ? g.entries.map((e) => (e.id === entry.id ? entry : e)) : [...g.entries, entry] };
    },
    what,
  );
}

export function removeEntry(groupId: string, entryId: string, what: Words = () => t("Entry deleted")): Entry | null {
  const entry = getGroup(groupId)?.entries.find((e) => e.id === entryId);
  if (!entry) return null;
  patchGroup(groupId, (g) => ({ ...g, entries: g.entries.filter((e) => e.id !== entryId), deleted: { ...g.deleted, [entryId]: Date.now() } }), what);
  return entry;
}

/** Adds many entries at once, with the people they mention: from a list of another app. */
export function addEntries(groupId: string, entries: Entry[], members: Member[], what: Words) {
  patchGroup(groupId, (g) => ({ ...g, members: [...g.members, ...members.filter((m) => !g.members.some((old) => old.id === m.id))], entries: [...g.entries, ...entries] }), what);
}

/** Saves a repeating expense and adds everything that is due by now. Returns the entries that came of it. */
export function saveRepeat(groupId: string, rule: Repeat, what: Words, also?: (group: Group) => Group): Entry[] {
  let added: Entry[] = [];
  patchGroup(
    groupId,
    (g) => {
      const from = also ? also(g) : g;
      const repeats = from.repeats ?? [];
      const next = { ...from, deleted: without(from.deleted, rule.id), repeats: repeats.some((one) => one.id === rule.id) ? repeats.map((one) => (one.id === rule.id ? rule : one)) : [...repeats, rule] };
      const due = addDue(next, today());
      added = due.added;
      return due.group;
    },
    what,
  );
  return added;
}

/** The entries it has made stay. */
export function removeRepeat(groupId: string, ruleId: string, what: Words) {
  patchGroup(groupId, (g) => ({ ...g, repeats: (g.repeats ?? []).filter((rule) => rule.id !== ruleId), deleted: { ...g.deleted, [ruleId]: Date.now() } }), what);
}

/**
 * Adds the repeating expenses that have come due since the last visit. That is not a step to undo: the days would
 * only come due again. Returns how many were added to which group.
 */
export function catchUp(): { group: Group; added: Entry[] }[] {
  const day = today();
  const found = getGroups()
    .map((group) => addDue(group, day))
    .filter(({ added }) => added.length > 0);
  if (!found.length) return [];
  const onDay = (from: State): State => ({ ...from, groups: from.groups.map((group) => addDue(group, day).group) });
  past = past.map((step) => ({ ...step, before: onDay(step.before) }));
  future = future.map((step) => ({ ...step, before: onDay(step.before) }));
  const due = new Map(found.map(({ group }) => [group.id, group]));
  keep({ ...state, groups: state.groups.map((group) => due.get(group.id) ?? group) });
  return found;
}

export function setBudget(groupId: string, category: string, budget: Budget | null, joins?: string) {
  patchGroup(
    groupId,
    (g) => {
      const budgets = Object.fromEntries(Object.entries(g.budgets ?? {}).filter(([key]) => key !== category));
      return { ...g, budgets: budget ? { ...budgets, [category]: budget } : budgets };
    },
    () => t(budget ? "Budget changed" : "Budget removed"),
    joins,
  );
}

export type ImportMode = "add" | "merge" | "replace" | "copy";

/**
 * Brings a group from a file or a link into this device.
 *  - add: it is not here yet.
 *  - merge: combine with the copy already here (matched by group id).
 *  - replace: the incoming copy overwrites the one here.
 *  - copy: keep both, the incoming one under a new id.
 * Returns the id of the group to open.
 */
export function importGroup(incoming: Group, mode: ImportMode): string {
  const existing = getGroups().find((g) => g.id === incoming.id);
  const name = groupName(incoming);
  if (existing && (mode === "merge" || mode === "replace")) {
    const next = (now: Group) => (mode === "merge" ? mergeGroups(now, incoming) : { ...incoming, updatedAt: Date.now() });
    commit((groups) => groups.map((g) => (g.id === existing.id ? next(g) : g)), () => t(mode === "merge" ? "Groups merged" : "Group replaced"));
    return existing.id;
  }
  const source = existing ? displayGroup(incoming) : incoming;
  const added: Group = existing ? { ...source, id: newId(), name: `${source.name} ${t("(copy)")}` } : incoming;
  commit((groups) => [added, ...groups], () => t("{name} added", { name }));
  return added.id;
}
