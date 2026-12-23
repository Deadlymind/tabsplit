"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { edited } from "@/kit/edits";
import { CLASSIC_KEY } from "@/lib/site";
import { withCurrency } from "@/lib/split/budget";
import { readClassic, seenOf, takeClassic } from "@/lib/split/classic";
import { newId, today } from "@/lib/split/ids";
import { displayGroup } from "@/lib/split/presentation";
import { addDue } from "@/lib/split/repeat";
import { SAMPLE_GROUP_ID, sampleGroup } from "@/lib/split/sample";
import { budgetMark, mergeGroups, sanitizeGroup } from "@/lib/split/share";
import { memberInUse } from "@/lib/split/stats";
import type { Budget, Entry, Group, Member } from "@/lib/split/types";

/**
 * Everything the app knows lives here and in localStorage, nowhere else.
 * The store is a plain module so that it can be read with useSyncExternalStore.
 */
const STORAGE_KEY = "tabsplit.groups";
/** What the classic design had saved when this one last looked there. */
const SEEN_KEY = "tabsplit.classic";

/**
 * `unreadable` holds, as text, every group that was found in storage but could not be read. They are written
 * back with each save, so a group the app cannot show is never erased by the next change.
 */
type State = { groups: Group[]; unreadable: string[] };
type Words = () => string;
/** One step of the undo line: how it was before, and what was done. */
type Step = {
  before: State;
  what: Words;
  at: number;
  joins?: string;
  /** Only where everything was cleared, in both designs: what else was stored before. */
  stored?: Record<string, string | null>;
};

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
let changedTwice: ((found: { names: string[]; back: boolean }) => void) | null = null;
/** Unreadable groups found before the UI was ready to say so. */
let unreported = 0;
/** The step that takes back what the classic design has changed in entries that were changed here as well. */
let takeBack: Step | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) listener();
};

function textAt(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
const rawText = () => textAt(STORAGE_KEY);

/** Puts texts back as they were, or removes what was not there. False when the browser refuses. */
function putBack(texts: Record<string, string | null>): boolean {
  try {
    for (const [key, text] of Object.entries(texts)) {
      if (text === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, text);
    }
    return true;
  } catch {
    return false;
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

/**
 * Takes over what is new in the classic design. True when something has changed here.
 * Older steps know nothing of it and would take it away again, so there is no way back behind it.
 */
function lookThere(): boolean {
  const text = textAt(CLASSIC_KEY);
  const taken = text === null ? null : takeClassic(state.groups, seenOf(textAt(SEEN_KEY)), text);
  if (!taken) return false;
  const { groups, mine, both, damaged, seen } = taken;
  const same = groups.length === state.groups.length && groups.every((group, i) => group === state.groups[i]);
  // Where the version that was here is the later one, there is nothing to go back to.
  takeBack = both.length > 0 && JSON.stringify(mine) !== JSON.stringify(groups) ? { before: { groups: mine, unreadable: state.unreadable }, what: () => t("Changes from the classic design"), at: Date.now() } : null;
  if (!same) {
    future = [];
    past = takeBack ? [takeBack] : [];
    state = { groups, unreadable: state.unreadable };
    stored = write(state);
    edited();
  }
  if (damaged.length) state = setAside(state, damaged);
  // Only what is stored here is known here.
  if (stored) putBack({ [SEEN_KEY]: JSON.stringify(seen) });
  sayTwice();
  return !same || damaged.length > 0;
}

/** Names what both designs have changed as soon as somebody listens, on the next visit if it has to be. */
function sayTwice() {
  const seen = seenOf(textAt(SEEN_KEY));
  if (!changedTwice || !seen.both.length) return;
  putBack({ [SEEN_KEY]: JSON.stringify({ ...seen, both: [] }) });
  changedTwice({ names: seen.both, back: takeBack !== null && past.at(-1) === takeBack });
}

/** Another page of the app has changed the groups. What could be undone here belongs to an older state. */
function adopt() {
  state = read();
  past = [];
  future = [];
  // A message that still offers Undo lets go of it.
  edited();
}
/** Never write over what another page has saved a moment ago. */
function takeOver() {
  if (stored && rawText() !== known) adopt();
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  state = read();
  lookThere();
  window.addEventListener("storage", (event) => {
    if (event.key === CLASSIC_KEY) {
      takeOver();
      lookThere();
      tell();
    }
    // The key is null when everything of the site was cleared at once.
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    adopt();
    tell();
  });
  // A page the browser had put to sleep missed what happened in the meantime.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    takeOver();
    lookThere();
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
  takeOver();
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

/** Goes to the state of a step, and gives what is there now for the way in the other direction. */
function goTo(step: Step): Step {
  const { before, stored: texts } = step;
  const now = texts && Object.fromEntries(Object.keys(texts).map((key) => [key, textAt(key)]));
  const other: Step = { ...step, before: state, joins: undefined, stored: now };
  keep(before);
  // What the classic design has saved in the meantime is not written over.
  if (texts) putBack(Object.fromEntries(Object.entries(texts).filter(([key, text]) => text === null || now?.[key] === null)));
  return other;
}

/** Goes one step back and says which one it was, or gives null when there is none. */
export function undo(): Words | null {
  takeOver();
  const step = past.at(-1);
  if (!step) {
    tell();
    return null;
  }
  past = past.slice(0, -1);
  future = [goTo(step), ...future];
  tell();
  edited();
  return step.what;
}

export function redo(): Words | null {
  takeOver();
  const [step, ...rest] = future;
  if (!step) {
    tell();
    return null;
  }
  future = rest;
  past = [...past, goTo(step)];
  tell();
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
export const isStored = (): boolean => stored;
export const useStored = (): boolean => useSyncExternalStore(subscribe, isStored, () => true);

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

/** Lets the UI name the entries that were changed in both designs. "back": one step back brings the versions that were here. */
export function onChangedTwice(handler: (found: { names: string[]; back: boolean }) => void) {
  changedTwice = handler;
  sayTwice();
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

/** One change to one group. */
export function patchGroup(id: string, change: (g: Group) => Group, what: Words, joins?: string) {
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
  patchGroup(id, (g) => ({ ...withCurrency(g, patch.currency ?? g.currency), ...patch }), () => t("Group updated"), `group ${id}`);
}

export function removeGroup(id: string) {
  const name = getGroup(id)?.name ?? "";
  commit((groups) => (groups.some((g) => g.id === id) ? groups.filter((g) => g.id !== id) : groups), () => t("Deleted “{name}”", { name }));
}

let inClassic: { text: string | null } & ReturnType<typeof readClassic> = { text: null, groups: [], damaged: [] };
/** What the classic design has saved, read once for as long as it stays the same. */
function classicNow(): ReturnType<typeof readClassic> {
  const text = textAt(CLASSIC_KEY);
  if (text !== inClassic.text) inClassic = { text, ...(text === null ? { groups: [], damaged: [] } : readClassic(text)) };
  return inClassic;
}

/** A group as the classic design has it. One that was deleted here is still there. */
export const groupInClassic = (id: string): Group | undefined => classicNow().groups.find((group) => group.id === id);

/** How many groups lie in this browser. One that is in both designs counts once. */
function countAll(): number {
  const { groups, unreadable } = getSnapshot();
  const there = classicNow();
  return new Set([...groups, ...there.groups].map((group) => group.id)).size + new Set([...unreadable, ...there.damaged]).size;
}
export const useCountOfAll = (): number => useSyncExternalStore(subscribe, countAll, () => 0);
const countThere = (): number => classicNow().groups.length + classicNow().damaged.length;
/** How many of them the classic design has. */
export const useCountInClassic = (): number => useSyncExternalStore(subscribe, countThere, () => 0);

/** Everything goes, in both designs, also what could not be read. It can be taken back until the page is closed. */
export function clearGroups() {
  const before = getSnapshot();
  if (!countAll()) return;
  const texts = Object.fromEntries([CLASSIC_KEY, SEEN_KEY].map((key) => [key, textAt(key)]));
  past = [...past, { before, what: () => t("Cleared all groups"), at: Date.now(), stored: texts }].slice(-MAX_STEPS);
  future = [];
  state = EMPTY;
  stored = putBack({ [STORAGE_KEY]: null, [CLASSIC_KEY]: null, [SEEN_KEY]: null });
  known = rawText();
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

export function removeMember(groupId: string, memberId: string): Member | null {
  const group = getGroup(groupId);
  const member = group?.members.find((m) => m.id === memberId);
  if (!group || !member || memberInUse(group, memberId)) return null;
  // The mark keeps them from coming back with the next copy of the group.
  patchGroup(groupId, (g) => ({ ...g, members: g.members.filter((m) => m.id !== memberId), deleted: { ...g.deleted, [memberId]: Date.now() } }), () => t("{name} removed", { name: member.name }));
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
  const there = textAt(CLASSIC_KEY);
  if (there !== null) putBack({ [CLASSIC_KEY]: `${there} ` });
  patchGroup(groupId, (g) => ({ ...g, members: [...g.members, ...members.filter((m) => !g.members.some((old) => old.id === m.id))], entries: [...g.entries, ...entries] }), what);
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
      const [mark, at] = [budgetMark(category), Date.now()];
      return budget ? { ...g, budgets: { ...budgets, [category]: { ...budget, at } }, deleted: without(g.deleted, mark) } : { ...g, budgets, deleted: { ...g.deleted, [mark]: at } };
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
  if (existing && (mode === "merge" || mode === "replace")) {
    const next = (now: Group) => (mode === "merge" ? mergeGroups(now, incoming) : { ...incoming, updatedAt: Date.now() });
    commit((groups) => groups.map((g) => (g.id === existing.id ? next(g) : g)), () => t(mode === "merge" ? "Groups merged" : "Group replaced"));
    return existing.id;
  }
  const source = existing ? displayGroup(incoming) : incoming;
  const added: Group = existing ? { ...source, id: newId(), name: `${source.name} ${t("(copy)")}` } : incoming;
  commit((groups) => [added, ...groups], () => t("Group added"));
  return added.id;
}
