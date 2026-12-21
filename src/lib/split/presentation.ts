import { locale, plural, t } from "../../i18n";
import { SAMPLE_GROUP_ID, sampleGroup } from "./sample";
import type { Entry, Group } from "./types";

// Keep the stored group, shared snapshot and backup in their original form.
// Only fields still matching the built-in example at the same ID are translated.
const sample = sampleGroup(0);
const originals = new Map(sample.entries.map((e) => [e.id, e]));

export function groupName(group: Pick<Group, "id" | "name">): string {
  return group.id === SAMPLE_GROUP_ID && group.name === sample.name ? t(sample.name) : group.name;
}

export function sampleField(groupId: string, entryId: string, field: "description" | "note" | "item", value: string, itemId?: string) {
  const original = groupId === SAMPLE_GROUP_ID ? originals.get(entryId) : undefined;
  if (!original || !value) return value;
  const expected = field === "item"
    ? original.split.type === "itemized" && original.split.items.find((i) => i.id === itemId)?.name
    : original[field];
  return value === expected ? t(value) : value;
}

export function displayEntry(groupId: string, e: Entry): Entry {
  if (groupId !== SAMPLE_GROUP_ID || !originals.has(e.id)) return e;
  return {
    ...e,
    description: sampleField(groupId, e.id, "description", e.description),
    ...(e.note && { note: sampleField(groupId, e.id, "note", e.note) }),
    split: e.split.type !== "itemized" ? e.split : {
      ...e.split,
      items: e.split.items.map((i) => ({ ...i, name: sampleField(groupId, e.id, "item", i.name, i.id) })),
    },
  };
}

export function displayGroup(group: Group, lang = locale()): Group {
  if (lang === "en" || group.id !== SAMPLE_GROUP_ID) return group;
  return { ...group, name: groupName(group), entries: group.entries.map((e) => displayEntry(group.id, e)) };
}

export const peopleCount = (n: number) => plural(n, "{count} person", "{count} people");
export const entryCount = (n: number) => plural(n, "{count} entry", "{count} entries");

export function unreadableCount(n: number) {
  return plural(n, "{count} group on this device could not be read and is not shown.", "{count} groups on this device could not be read and are not shown.");
}
