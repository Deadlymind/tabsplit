"use client";

import { t } from "@/i18n";
import { toast } from "@/kit";
import { redo, undo } from "@/lib/store";

/** One step back, and what it was: the change may lie in another tab of the page. */
export function undoOne() {
  const what = undo();
  if (what) toast(t("Undone: {what}", { what: what() }), { id: "done", duration: 3500 });
}

export function redoOne() {
  const what = redo();
  if (what) toast(t("Done again: {what}", { what: what() }), { id: "done", duration: 3500 });
}
