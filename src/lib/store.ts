"use client";

import { useSyncExternalStore } from "react";
import { newId } from "@/lib/split/ids";
import { sanitizeGroup, mergeGroups } from "@/lib/split/share";
import { involves } from "@/lib/split/stats";
import type { Entry, Group, Member } from "@/lib/split/types";

/**
 * Everything the app knows lives here and in localStorage, nowhere else.
 * The store is a plain module so that it can be read with useSyncExternalStore.
 */
const STORAGE_KEY = "tabsplit:v1";

type State = { groups: Group[] };

const EMPTY: State = { groups: [] };
let state: State = EMPTY;
let loaded = false;
let saveFailed: ((message: string) => void) | null = null;
const listeners = new Set<() => void>();

function read(): State {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const data = JSON.parse(raw) as { groups?: unknown[] };
    const groups: Group[] = [];
    for (const g of Array.isArray(data.groups) ? data.groups : []) {
      try {
        groups.push(sanitizeGroup(g));
      } catch {
        // A group that cannot be read is left out rather than breaking the others.
      }
    }
    return { groups };
  } catch {
    return EMPTY;
  }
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
  state = { groups };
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
    name: draft.name.trim() || "Untitled group",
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

/** A member can only leave while no entry mentions them; otherwise past balances would change. */
export function memberInUse(group: Group, memberId: string): boolean {
  return group.entries.some((e) => involves(e, memberId));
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
    const copy: Group = { ...incoming, id: existing ? newId() : incoming.id, name: existing ? `${incoming.name} (copy)` : incoming.name };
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
