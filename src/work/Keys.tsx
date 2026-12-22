"use client";

import { t } from "@/i18n";
import { useCommands } from "@/kit";
import type { Group } from "@/lib/split/types";
import { useTimeline } from "@/lib/store";
import { useLocale } from "@/use-locale";
import { saveBackup } from "./files";
import { redoOne, undoOne } from "./steps";

/** The keys of the workspace. They rest while the form for an entry is open: it has the same ones for itself. */
export function Keys({ group, onAdd, onOpenFile }: { group?: Group; onAdd?: () => void; onOpenFile: () => void }) {
  useLocale();
  const line = useTimeline();
  useCommands([
    { id: "add-entry", title: t("Add an expense"), keys: "n", run: () => onAdd?.(), when: Boolean(onAdd) },
    { id: "undo", title: t("Undo"), keys: "mod+z", run: undoOne, when: Boolean(line.undo) },
    { id: "redo", title: t("Redo"), keys: ["mod+shift+z", "mod+y"], run: redoOne, when: Boolean(line.redo) },
    { id: "save", title: t("Save a backup of the group"), keys: "mod+s", run: () => group && saveBackup(group), when: Boolean(group) },
    { id: "open", title: t("Open a file"), keys: "mod+o", run: onOpenFile },
    { id: "print", title: t("Print or save as PDF"), run: () => window.print(), when: Boolean(group) },
  ]);
  return null;
}
