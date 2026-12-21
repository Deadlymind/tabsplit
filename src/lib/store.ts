"use client";

import { t } from "../i18n";
import { displayGroup } from "./split/presentation";
import { useSyncExternalStore } from "react";
import { newId } from "@/lib/split/ids";
import { sanitizeGroup, mergeGroups } from "@/lib/split/share";
import { mentions } from "@/lib/split/stats";
import type { Entry, Group, Member } from "@/lib/split/types";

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

const EMPTY: State = { groups: [], unreadable: [] };
const MAX_UNREADABLE = 20;
let state: State = EMPTY;
let loaded = false;
let saveFailed: ((message: string) => void) | null = null;
let loadProblem: ((count: number) => void) | null = null;
/** Unreadable groups found before the UI was ready to say so. */
let unreported = 0;
const listeners = new Set<() => void>();

function read(): State {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return EMPTY;
  }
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

/** Moves newly found unreadable groups out of the list, saves that at once and tells the user. */
function setAside(found: State, fresh: string[]): State {
  const added = fresh.filter((text, i) => !found.unreadable.includes(text) && fresh.indexOf(text) === i);
  const next: State = { groups: found.groups, unreadable: [...found.unreadable, ...added].slice(-MAX_UNREADABLE) };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage is full or blocked. What is stored stays as it was and is found again on the next visit.
  }
  if (added.length > 0) {
    if (loadProblem) loadProblem(added.length);
    else unreported += added.length;
  }
  return next;
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  state = read();
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = read();
    listeners.forEach((l) => l());
  });
}

function commit(groups: Group[]) {
  state = { groups, unreadable: state.unreadable };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    saveFailed?.("Could not save to this device. Storage may be full or blocked; export your groups to keep them.");
  }
  listeners.forEach((l) => l());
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
  state = { groups: state.groups, unreadable: [] };
  commit(state.groups);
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

export function getGroup(id: string): Group | undefined {
  return getGroups().find((g) => g.id === id);
}

function patchGroup(id: string, change: (g: Group) => Group) {
  commit(getGroups().map((g) => (g.id === id ? { ...change(g), updatedAt: Date.now() } : g)));
}

export type GroupDraft = { name: string; currency: string; emoji: string; color: string; members: string[] };

export function createGroup(draft: GroupDraft): Group {
  const now = Date.now();
  const group: Group = {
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
  };
  commit([group, ...getGroups()]);
  return group;
}

export function updateGroup(id: string, patch: Partial<Pick<Group, "name" | "currency" | "emoji" | "color">>) {
  patchGroup(id, (g) => ({ ...g, ...patch }));
}

/** Removes a group and returns what is needed to put it back. */
export function removeGroup(id: string): { group: Group; index: number } | null {
  const groups = getGroups();
  const index = groups.findIndex((g) => g.id === id);
  if (index < 0) return null;
  commit(groups.filter((g) => g.id !== id));
  return { group: groups[index], index };
}

export function restoreGroup(group: Group, index: number) {
  const groups = getGroups().filter((g) => g.id !== group.id);
  groups.splice(Math.min(index, groups.length), 0, group);
  commit(groups);
}

export function addMember(groupId: string, name: string): Member {
  const member = { id: newId(), name: name.trim() };
  patchGroup(groupId, (g) => ({ ...g, members: [...g.members, member] }));
  return member;
}

export function renameMember(groupId: string, memberId: string, name: string) {
  patchGroup(groupId, (g) => ({ ...g, members: g.members.map((m) => (m.id === memberId ? { ...m, name: name.trim() } : m)) }));
}

/**
 * A member can only leave while no entry mentions them; otherwise past balances would change. A mention with
 * an amount of zero counts too: an entry that names someone outside the group cannot be read back.
 */
export function memberInUse(group: Group, memberId: string): boolean {
  return group.entries.some((e) => mentions(e, memberId));
}

export function removeMember(groupId: string, memberId: string): { member: Member; index: number } | null {
  const group = getGroup(groupId);
  if (!group || memberInUse(group, memberId)) return null;
  const index = group.members.findIndex((m) => m.id === memberId);
  if (index < 0) return null;
  patchGroup(groupId, (g) => ({ ...g, members: g.members.filter((m) => m.id !== memberId) }));
  return { member: group.members[index], index };
}

export function restoreMember(groupId: string, member: Member, index: number) {
  patchGroup(groupId, (g) => {
    if (g.members.some((m) => m.id === member.id)) return g;
    const members = [...g.members];
    members.splice(Math.min(index, members.length), 0, member);
    return { ...g, members };
  });
}

/** Adds a new entry or replaces the one with the same id. */
export function saveEntry(groupId: string, entry: Entry) {
  patchGroup(groupId, (g) => {
    const exists = g.entries.some((e) => e.id === entry.id);
    const deleted = { ...g.deleted };
    delete deleted[entry.id];
    return { ...g, deleted, entries: exists ? g.entries.map((e) => (e.id === entry.id ? entry : e)) : [...g.entries, entry] };
  });
}

/**
 * Puts a deleted entry back. Anyone it mentions who was removed from the group in the meantime comes back with
 * it, at their old place: without them the entry would name a stranger and the group could not be read again.
 */
export function restoreEntry(groupId: string, entry: Entry, membersThen: Member[]) {
  patchGroup(groupId, (g) => {
    const members = [...g.members];
    membersThen.forEach((member, index) => {
      if (mentions(entry, member.id) && !members.some((m) => m.id === member.id)) members.splice(Math.min(index, members.length), 0, member);
    });
    const deleted = { ...g.deleted };
    delete deleted[entry.id];
    return { ...g, members, deleted, entries: [...g.entries.filter((e) => e.id !== entry.id), entry] };
  });
}

export function removeEntry(groupId: string, entryId: string): Entry | null {
  const entry = getGroup(groupId)?.entries.find((e) => e.id === entryId);
  if (!entry) return null;
  patchGroup(groupId, (g) => ({
    ...g,
    entries: g.entries.filter((e) => e.id !== entryId),
    deleted: { ...g.deleted, [entryId]: Date.now() },
  }));
  return entry;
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
  const groups = getGroups();
  const existing = groups.find((g) => g.id === incoming.id);
  if (mode === "copy" || (mode !== "add" && !existing)) {
    const source = existing ? displayGroup(incoming) : incoming;
    const copy: Group = { ...source, id: existing ? newId() : incoming.id, name: existing ? `${source.name} ${t("(copy)")}` : incoming.name };
    commit([copy, ...groups]);
    return copy.id;
  }
  if (!existing) {
    commit([incoming, ...groups]);
    return incoming.id;
  }
  const next = mode === "merge" ? mergeGroups(existing, incoming) : { ...incoming, updatedAt: Date.now() };
  commit(groups.map((g) => (g.id === existing.id ? next : g)));
  return existing.id;
}
