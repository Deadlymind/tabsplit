"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { entryCount, groupName, peopleCount } from "@/lib/split/presentation";

import { useMemo, useState } from "react";
import { Copy, GitMerge, Plus, Replace } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { computeStats } from "@/lib/split/stats";
import { ImportError, parseGroupFile, previewMerge } from "@/lib/split/share";
import type { Group } from "@/lib/split/types";
import { importGroup, useGroups, type ImportMode } from "@/lib/store";
import { formatMoney } from "@/lib/split/money";
import { GroupBadge, LiveMessage } from "./shared";

export type PendingImport = { group: Group; source: "link" | "file" };

/** Reads a group from a chosen file, or shows why it could not be read. */
export async function readGroupFile(file: File): Promise<Group | null> {
  if (file.size > 20 * 1024 * 1024) {
    toast.error("That file is too large to be a TabSplit group.");
    return null;
  }
  try {
    return parseGroupFile(await file.text());
  } catch (error) {
    toast.error(error instanceof ImportError ? error.message : "That file could not be read.");
    return null;
  }
}

function Choice({ icon: Icon, title, text, onClick, primary }: { icon: typeof Plus; title: string; text: string; onClick: () => void; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "flex w-full items-start gap-3 rounded-xl border p-3 text-start outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 " +
        (primary ? "border-foreground/60 bg-brand-soft/60" : "")
      }
    >
      <Icon className="mt-0.5 size-5 shrink-0" />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted-foreground">{text}</span>
      </span>
    </button>
  );
}

export function ImportDialog({ pending, onClose, onImported }: { pending: PendingImport | null; onClose: () => void; onImported: (groupId: string) => void }) {
  const lang = useLocale();
  const groups = useGroups();
  // Keep showing the last import while the dialog fades out, so it does not collapse to an empty shell.
  const [shown, setShown] = useState(pending);
  if (pending && pending !== shown) setShown(pending);
  const incoming = shown?.group;
  const existing = incoming ? groups.find((g) => g.id === incoming.id) : undefined;
  const stats = useMemo(() => (incoming ? computeStats(incoming) : null), [incoming]);
  const preview = useMemo(() => (incoming && existing ? previewMerge(existing, incoming) : null), [incoming, existing]);

  function run(mode: ImportMode) {
    if (!incoming) return;
    const id = importGroup(incoming, mode);
    toast.success(mode === "merge" ? "Groups merged" : mode === "replace" ? "Group replaced" : <LiveMessage render={() => t("{name} added to this device", { name: groupName(incoming) })} />);
    onImported(id);
  }

  const changes = preview
    ? [
        preview.added > 0 && t("New entries: {count}", { count: preview.added.toLocaleString(lang) }),
        preview.updated > 0 && t("Updated: {count}", { count: preview.updated.toLocaleString(lang) }),
        preview.removed > 0 && t("Deleted: {count}", { count: preview.removed.toLocaleString(lang) }),
        preview.newMembers > 0 && t("New people: {count}", { count: preview.newMembers.toLocaleString(lang) }),
      ].filter(Boolean)
    : [];

  return (
    <Dialog open={pending !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-md">
        {incoming && stats && (
          <div className="space-y-4">
            <div>
              <DialogTitle className="font-heading text-lg font-bold">{shown?.source === "link" ? "Someone shared a group with you" : "Import a group"}</DialogTitle>
              <DialogDescription className="mt-1">
                {shown?.source === "link" ? "This link contains a snapshot of a group. Nothing was uploaded: the data is in the link itself." : "This file contains a TabSplit group."}
              </DialogDescription>
            </div>
            <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
              <GroupBadge group={incoming} />
              <div className="min-w-0">
                <div translate="no" className="truncate font-medium">{groupName(incoming)}</div>
                <div className="text-sm text-muted-foreground">
                  {peopleCount(incoming.members.length)} · {entryCount(incoming.entries.length)} · {t("{amount} spent", { amount: formatMoney(stats.total, incoming.currency) })}
                </div>
                <div translate="no" className="truncate text-xs text-muted-foreground">{incoming.members.map((m) => m.name).join(", ")}</div>
              </div>
            </div>
            {existing ? (
              <div className="space-y-2">
                <p className="text-sm">
                  <span translate="no">{t("You already have {name} on this device. What should happen?", { name: groupName(existing) })}</span>
                </p>
                <Choice
                  primary
                  icon={GitMerge}
                  title="Merge"
                  text={
                    changes.length > 0
                      ? `${t("Keep entries from both copies. The latest edit of each wins.")} ${changes.join(" · ")}.`
                      : "Keep entries from both copies. Your copy already has everything that is in this one."
                  }
                  onClick={() => run("merge")}
                />
                <Choice icon={Replace} title="Replace" text="Overwrite your copy with this one. Entries only you have are lost." onClick={() => run("replace")} />
                <Choice icon={Copy} title="Keep both" text="Add this one as a separate group." onClick={() => run("copy")} />
              </div>
            ) : (
              <Choice primary icon={Plus} title="Add to my groups" text="Saved on this device only, like every group." onClick={() => run("add")} />
            )}
            <div className="flex justify-end">
              <Button variant="outline" className="h-11 px-4" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
