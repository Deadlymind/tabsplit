"use client";

import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { groupName } from "@/lib/split/presentation";
import { ImportError, parseGroupFile, serializeGroup } from "@/lib/split/share";
import type { Group } from "@/lib/split/types";

/** Files with groups and lists that the workspace opens. */
export const OPENS = ".json,.csv,.tsv,.txt";
const MOST_BYTES = 20 * 1024 * 1024;

/** Where an entry is kept that is not finished yet. Each group has its own. */
export const entryDraft = (groupId: string): string => `tabsplit.entry.${groupId}`;
/** The same for the one line above the slips. */
export const lineDraft = (groupId: string): string => `tabsplit.line.${groupId}`;
/** And for the names of a group that is not made yet. */
export const newGroupDraft = "tabsplit.new";
/** Everything that was begun in a group. */
export const draftsOf = (groupId: string): string[] => [entryDraft(groupId), lineDraft(groupId)];

export const saveBackup = (group: Group) => save(new Blob([serializeGroup(group)], { type: "application/json" }), fileName(`${groupName(group)}.tabsplit`, "json"));

export async function saveCsv(group: Group) {
  const { entryRows, toCsv } = await import("@/lib/split/export");
  save(new Blob([toCsv(entryRows(group))], { type: "text/csv;charset=utf-8" }), fileName(groupName(group), "csv"));
}

export async function saveWorkbook(group: Group) {
  const { groupSheets, toXlsx } = await import("@/lib/split/export");
  save(new Blob([toXlsx(groupSheets(group)) as Uint8Array<ArrayBuffer>], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), fileName(groupName(group), "xlsx"));
}

/** What came in: a whole group, or the text of a list. */
export type Incoming = { group: Group } | { list: string; name: string };

/** Reads a chosen file, or says why it cannot be read. */
export async function readFile(file: File): Promise<Incoming | null> {
  if (file.size > MOST_BYTES) {
    toast.error(t("{name} is too large to be a group or a list of expenses.", { name: file.name }));
    return null;
  }
  try {
    const text = await file.text();
    // The ending is only a hint: some apps save JSON as text.
    if (/^\uFEFF?\s*[{[]/.test(text)) return { group: parseGroupFile(text.replace(/^\uFEFF/, "")) };
    if (/\.json$/i.test(file.name)) throw new ImportError("This file is not valid JSON.");
    return { list: text, name: file.name };
  } catch (error) {
    toast.error(t("{name} could not be opened.", { name: file.name }), { description: error instanceof ImportError ? t(error.message) : t("That file could not be read.") });
    return null;
  }
}
