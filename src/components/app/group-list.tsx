"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { groupName, unreadableCount } from "@/lib/split/presentation";

import { useRef } from "react";
import { ChevronRight, Download, FileUp, FlaskConical, Plus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { computeBalances, totalOutstanding } from "@/lib/split/compute";
import { formatMoney } from "@/lib/split/money";
import { computeStats } from "@/lib/split/stats";
import type { Group } from "@/lib/split/types";
import { readGroupFile, type PendingImport } from "./import-dialog";
import { discardUnreadable, useUnreadable } from "@/lib/store";
import { GroupBadge, download } from "./shared";

/** Shown while the browser holds a group that this version cannot read: the data is kept, and can be taken out. */
function UnreadableNotice() {
  const kept = useUnreadable();
  if (kept.length === 0) return null;
  const file = () =>
    JSON.stringify(
      kept.map((text) => {
        try {
          return JSON.parse(text) as unknown;
        } catch {
          return text;
        }
      }),
      null,
      2,
    );
  return (
    <div role="status" className="mt-5 rounded-2xl border border-destructive/40 bg-destructive/5 p-3.5 text-start text-sm">
      <p className="font-medium">
        {unreadableCount(kept.length)}
      </p>
      <p className="mt-1 text-muted-foreground">
        The data is still kept in this browser and nothing was deleted. Download it to keep a copy.
      </p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => download("tabsplit-unreadable-groups.json", file(), "application/json")}>
          <Download /> Download the data
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            if (window.confirm(t("Remove this kept data from this device? This cannot be undone."))) discardUnreadable();
          }}
        >
          Discard it
        </Button>
      </div>
    </div>
  );
}

function GroupCard({ group, onOpen }: { group: Group; onOpen: () => void }) {
  const total = computeStats(group).total;
  const outstanding = totalOutstanding(computeBalances(group));
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3.5 text-start outline-none transition-colors hover:border-foreground/30 hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <GroupBadge group={group} />
        <span className="min-w-0 flex-1">
          <span translate="no" className="block truncate font-heading text-base font-bold">{groupName(group)}</span>
          <span translate="no" className="block truncate text-sm text-muted-foreground">
            {group.members.map((m) => m.name).join(", ")}
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">
            {t("{amount} spent", { amount: formatMoney(total, group.currency) })} ·{" "}
            {outstanding === 0 ? (
              <span className="text-pos">settled up</span>
            ) : (
              <>
                {t("{amount} to settle", { amount: formatMoney(outstanding, group.currency) })}
              </>
            )}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted-foreground rtl:rotate-180" />
      </button>
    </li>
  );
}

export function GroupList({
  groups,
  onOpen,
  onNew,
  onSample,
  onImport,
}: {
  groups: Group[];
  onOpen: (id: string) => void;
  onNew: () => void;
  onSample: () => void;
  onImport: (pending: PendingImport) => void;
}) {
  useLocale();
  const fileInput = useRef<HTMLInputElement>(null);
  const brand = "h-11 bg-brand px-5 text-base font-semibold text-brand-foreground hover:bg-brand/85";
  const picker = (
    <input
      ref={fileInput}
      type="file"
      accept=".json,application/json"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        const imported = await readGroupFile(file);
        if (imported) onImport({ group: imported, source: "file" });
      }}
    />
  );

  if (groups.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-10 text-center sm:py-16">
        <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-brand text-3xl" aria-hidden="true">
          🧾
        </div>
        <h1 className="mt-5 text-3xl font-extrabold tracking-tight">Start a tab</h1>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          Make a group for a trip, a flat or a night out, add what everyone paid, and TabSplit works out who owes whom.
        </p>
        <div className="mt-6 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Button className={brand} onClick={onNew}>
            <Plus /> New group
          </Button>
          <Button variant="outline" className="h-11 px-4" onClick={onSample}>
            <FlaskConical /> Explore a sample group
          </Button>
          <Button variant="ghost" className="h-11 px-4" onClick={() => fileInput.current?.click()}>
            <FileUp /> Import a file
          </Button>
        </div>
        <UnreadableNotice />
        <p className="mt-8 flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
          <ShieldCheck className="size-4 shrink-0 text-brand-ink" /> No account. Everything stays in this browser.
        </p>
        {picker}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">My groups</h1>
        <div className="flex gap-2">
          <Button variant="outline" className="h-11 px-3" onClick={() => fileInput.current?.click()}>
            <FileUp /> Import
          </Button>
          <Button className={brand} onClick={onNew}>
            <Plus /> New group
          </Button>
        </div>
      </div>
      <UnreadableNotice />
      <ul className="mt-5 space-y-2.5">
        {groups.map((g) => (
          <GroupCard key={g.id} group={g} onOpen={() => onOpen(g.id)} />
        ))}
      </ul>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="size-4 shrink-0 text-brand-ink" /> Saved in this browser only. Export a group to back it up.
        </span>
        <Button variant="ghost" size="sm" onClick={onSample}>
          <FlaskConical /> Sample group
        </Button>
      </div>
      {picker}
    </div>
  );
}
