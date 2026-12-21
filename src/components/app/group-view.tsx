"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { displayEntry, displayGroup, groupName, peopleCount } from "@/lib/split/presentation";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowLeftRight, ChartPie, ChevronDown, HandCoins, List, Plus, Scale, Users, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { computeBalances, totalOutstanding } from "@/lib/split/compute";
import { formatMoney } from "@/lib/split/money";
import { newId, today } from "@/lib/split/ids";
import { computeStats } from "@/lib/split/stats";
import type { Entry, EntryKind, Group } from "@/lib/split/types";
import { removeEntry, removeGroup, restoreEntry, restoreGroup } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ActivityTab } from "./activity-tab";
import { BalancesTab } from "./balances-tab";
import { draftFromEntry, newDraft, type Draft } from "./entry-draft";
import { EntryDialog } from "./entry-form";
import { GroupDialog } from "./group-dialog";
import type { PendingImport } from "./import-dialog";
import { InsightsTab } from "./insights-tab";
import { ManageTab } from "./manage-tab";
import { PrintSummary } from "./print-summary";
import { SettleTab } from "./settle-tab";
import { GroupBadge, LiveMessage } from "./shared";

export const TABS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "activity", label: "Activity", icon: List },
  { id: "balances", label: "Balances", icon: Scale },
  { id: "settle", label: "Settle up", icon: HandCoins },
  { id: "insights", label: "Insights", icon: ChartPie },
  { id: "group", label: "Group", icon: Users },
];

export function GroupView({
  group,
  tab,
  onTab,
  onBack,
  onImport,
}: {
  group: Group;
  tab: string;
  onTab: (tab: string) => void;
  onBack: () => void;
  onImport: (pending: PendingImport) => void;
}) {
  const lang = useLocale();
  const view = useMemo(() => displayGroup(group, lang), [group, lang]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingDetails, setEditingDetails] = useState(false);
  const current = TABS.some((t) => t.id === tab) ? tab : "activity";
  const stats = useMemo(() => computeStats(group), [group]);
  const outstanding = useMemo(() => totalOutstanding(computeBalances(group)), [group]);
  const canAdd = group.members.length >= 2;

  function add(kind: EntryKind) {
    if (!canAdd) {
      toast.error("Add at least two people to the group first.");
      onTab("group");
      return;
    }
    setDraft(newDraft(group, kind));
  }
  const edit = (entry: Entry) => setDraft(draftFromEntry(group.entries.find((e) => e.id === entry.id) ?? entry, group));
  const duplicate = (entry: Entry) => setDraft({ ...draftFromEntry(entry, group), id: newId(), isNew: true, date: today(), createdAt: Date.now() });

  function deleteEntry(entry: Entry) {
    const membersThen = group.members;
    const removed = removeEntry(group.id, entry.id);
    if (!removed) return;
    setDraft(null);
    toast(<LiveMessage render={() => t("Deleted “{name}”", { name: displayEntry(group.id, removed).description })} />, { duration: 8000, action: { label: "Undo", onClick: () => restoreEntry(group.id, removed, membersThen) } });
  }

  function deleteGroup() {
    const removed = removeGroup(group.id);
    if (!removed) return;
    onBack();
    toast(<LiveMessage render={() => t("Deleted “{name}”", { name: groupName(removed.group) })} />, { duration: 10000, action: { label: "Undo", onClick: () => restoreGroup(removed.group, removed.index) } });
  }

  // Press N anywhere outside a field to start a new expense.
  const dialogOpen = draft !== null || editingDetails;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "n" || e.ctrlKey || e.metaKey || e.altKey || dialogOpen || !canAdd) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector("[role=dialog],[role=menu]")) return;
      e.preventDefault();
      setDraft(newDraft(group, "expense"));
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [group, dialogOpen, canAdd]);

  const addMenu = (
    <DropdownMenuContent align="end" className="w-52">
      <DropdownMenuItem onSelect={() => add("income")}>
        <HandCoins /> Income or refund
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => add("transfer")}>
        <ArrowLeftRight /> Transfer between people
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  return (
    <>
      <div className="print:hidden">
        <button type="button" onClick={onBack} className="-ml-1 flex h-9 items-center gap-1 rounded-md px-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4 rtl:rotate-180" /> All groups
        </button>

        <header className="mt-2 flex flex-wrap items-center gap-3">
          <GroupBadge group={group} className="size-14 text-3xl" />
          <div className="min-w-0 flex-1">
            <h1 translate="no" className="truncate text-2xl font-extrabold tracking-tight">{view.name}</h1>
            <p translate="no" className="text-sm text-muted-foreground">
              {peopleCount(group.members.length)} · {t("{amount} spent", { amount: formatMoney(stats.total, group.currency) })} ·{" "}
              {outstanding === 0 ? t("settled up") : t("{amount} to settle", { amount: formatMoney(outstanding, group.currency) })}
            </p>
          </div>
          <div className="hidden items-center sm:flex">
            <Button className="h-11 rounded-r-none bg-brand px-4 text-base font-semibold text-brand-foreground hover:bg-brand/85" onClick={() => add("expense")}>
              <Plus /> Add expense
              <kbd className="ml-1 rounded border border-brand-foreground/30 px-1 text-[10px] font-medium opacity-70">N</kbd>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className="h-11 rounded-l-none border-l-brand-foreground/25 bg-brand px-2 text-brand-foreground hover:bg-brand/85" aria-label="Add something else">
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              {addMenu}
            </DropdownMenu>
          </div>
        </header>

        {/* Tabs: a bar under the header on wide screens, a thumb-reach bar at the bottom on phones. */}
        <nav aria-label="Group sections" className="mt-5 hidden border-b sm:block">
          <ul className="-mb-px flex flex-wrap gap-1">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-current={current === t.id ? "page" : undefined}
                  onClick={() => onTab(t.id)}
                  className={cn(
                    "flex h-11 items-center gap-2 border-b-2 border-transparent px-3 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:bg-muted",
                    current === t.id && "border-foreground text-foreground",
                  )}
                >
                  <t.icon className="size-4" /> {t.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-5 max-sm:pb-40">
          {current === "activity" && <ActivityTab group={view} onEdit={edit} onDuplicate={duplicate} onDelete={deleteEntry} onAdd={() => add("expense")} />}
          {current === "balances" && <BalancesTab group={view} onEdit={edit} />}
          {current === "settle" && <SettleTab group={group} />}
          {current === "insights" && <InsightsTab group={view} />}
          {current === "group" && <ManageTab group={group} onEditDetails={() => setEditingDetails(true)} onImport={onImport} onDeleteGroup={deleteGroup} />}
        </div>

        <div className={cn("pointer-events-none fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-30 flex flex-col items-end gap-2 sm:hidden", current === "group" && "hidden")}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="pointer-events-auto h-11 rounded-full bg-background px-4 shadow-md" aria-label="Add income or a transfer">
                <ArrowLeftRight /> Other
              </Button>
            </DropdownMenuTrigger>
            {addMenu}
          </DropdownMenu>
          <Button
            className="pointer-events-auto h-14 rounded-full bg-brand px-6 text-base font-semibold text-brand-foreground shadow-lg hover:bg-brand/85"
            onClick={() => add("expense")}
          >
            <Plus className="size-5!" /> Add expense
          </Button>
        </div>

        <nav aria-label="Group sections" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur sm:hidden">
          <ul className="grid grid-cols-5">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-current={current === t.id ? "page" : undefined}
                  onClick={() => onTab(t.id)}
                  className={cn("flex min-h-16 w-full flex-col px-0.5 leading-tight [overflow-wrap:anywhere] items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground outline-none focus-visible:bg-muted", current === t.id && "text-foreground")}
                >
                  <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", current === t.id && "bg-brand text-brand-foreground")}>
                    <t.icon className="size-5" />
                  </span>
                  {t.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <PrintSummary group={view} />
      <EntryDialog group={group} initial={draft} onClose={() => setDraft(null)} onAnother={setDraft} onDelete={(id) => {
        const entry = group.entries.find((e) => e.id === id);
        if (entry) deleteEntry(entry);
      }} />
      <GroupDialog open={editingDetails} group={group} onClose={() => setEditingDetails(false)} />
    </>
  );
}
