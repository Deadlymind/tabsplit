"use client";

import { locale, t } from "@/i18n";
import { entryCount, peopleCount } from "@/lib/split/presentation";

import { useMemo, useState } from "react";
import { Copy, ListFilter, MoreVertical, Pencil, Search, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CATEGORIES, categoryOf } from "@/lib/split/categories";
import { formatMoney } from "@/lib/split/money";
import { computeEntry } from "@/lib/split/compute";
import { computeStats, filterEntries, sortEntries, type EntryFilter } from "@/lib/split/stats";
import type { Entry, Group } from "@/lib/split/types";
import { cn } from "@/lib/utils";
import { EntryIcon, Money, NativeSelect, fieldClass, formatDate, joinNames, memberLookup } from "./shared";

const SPLIT_WORDS: Record<Entry["split"]["type"], string> = {
  equal: "split equally",
  exact: "split by amounts",
  percent: "split by percent",
  shares: "split by shares",
  itemized: "itemised",
};

/** One-line summary under an entry's title: who paid and who it was for. */
export function entrySubtitle(entry: Entry, group: Group): string {
  const who = memberLookup(group);
  const r = computeEntry(entry, group);
  const payers = joinNames(Object.keys(r.paid).map(who.name));
  if (entry.kind === "transfer") return t("{from} paid {to}", { from: payers, to: joinNames(Object.keys(r.shares).map(who.name)) });
  const count = Object.keys(r.shares).length;
  const forWhom =
    count === group.members.length && count > 1 ? t("everyone") : count === 1 ? who.name(Object.keys(r.shares)[0]) : peopleCount(count);
  if (entry.kind === "income") return t("{payers} received it · for {who}", { payers, who: forWhom });
  return entry.split.type === "equal"
    ? t("{payers} paid · for {who}", { payers, who: forWhom })
    : t("{payers} paid · {split}, {who}", { payers, split: t(SPLIT_WORDS[entry.split.type]), who: forWhom });
}

export function ActivityTab({
  group,
  onEdit,
  onDuplicate,
  onDelete,
  onAdd,
}: {
  group: Group;
  onEdit: (entry: Entry) => void;
  onDuplicate: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
  onAdd: () => void;
}) {
  const [filter, setFilter] = useState<EntryFilter>({});
  const [showFilters, setShowFilters] = useState(false);
  const active = [filter.memberId, filter.category, filter.kind, filter.from, filter.to].filter(Boolean).length;
  const filtering = active > 0 || !!filter.query?.trim();

  const entries = useMemo(() => sortEntries(filterEntries(group, filter)), [group, filter]);
  const stats = useMemo(() => computeStats(group, entries), [group, entries]);
  const days = useMemo(() => {
    const out: { date: string; entries: Entry[] }[] = [];
    for (const e of entries) {
      const last = out[out.length - 1];
      if (last && last.date === e.date) last.entries.push(e);
      else out.push({ date: e.date, entries: [e] });
    }
    return out;
  }, [entries]);

  if (group.entries.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed p-8 text-center">
        <p className="font-heading text-lg font-bold">Nothing on the tab yet</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Add the first expense: say what it was, how much, who paid and who it was for.</p>
        <Button className="mt-5 h-11 bg-brand px-5 text-base font-semibold text-brand-foreground hover:bg-brand/85" onClick={onAdd}>
          Add an expense
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            className={cn(fieldClass, "pl-9")}
            placeholder="Search entries"
            aria-label="Search entries"
            value={filter.query ?? ""}
            onChange={(e) => setFilter({ ...filter, query: e.target.value })}
          />
        </div>
        <Button variant={active > 0 ? "default" : "outline"} className="h-11 px-3" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}>
          <ListFilter /> Filters{active > 0 ? ` (${active})` : ""}
        </Button>
      </div>

      {showFilters && (
        <div className="grid grid-cols-2 gap-2 rounded-xl border bg-card p-3 md:grid-cols-5">
          <label className="text-xs text-muted-foreground">
            Person
            <NativeSelect className="mt-1 text-foreground" value={filter.memberId ?? ""} onChange={(e) => setFilter({ ...filter, memberId: e.target.value || undefined })}>
              <option value="">Anyone</option>
              {group.members.map((m) => (
                <option translate="no" key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="text-xs text-muted-foreground">
            Category
            <NativeSelect className="mt-1 text-foreground" value={filter.category ?? ""} onChange={(e) => setFilter({ ...filter, category: e.target.value || undefined })}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </label>
          <label className="text-xs text-muted-foreground max-md:col-span-2">
            Type
            <NativeSelect
              className="mt-1 text-foreground"
              value={filter.kind ?? ""}
              onChange={(e) => setFilter({ ...filter, kind: (e.target.value || undefined) as EntryFilter["kind"] })}
            >
              <option value="">All types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income and refunds</option>
              <option value="transfer">Transfers</option>
            </NativeSelect>
          </label>
          <label className="text-xs text-muted-foreground">
            From
            <input type="date" className={cn(fieldClass, "mt-1 text-foreground")} value={filter.from ?? ""} max={filter.to} onChange={(e) => setFilter({ ...filter, from: e.target.value || undefined })} />
          </label>
          <label className="text-xs text-muted-foreground">
            To
            <input type="date" className={cn(fieldClass, "mt-1 text-foreground")} value={filter.to ?? ""} min={filter.from} onChange={(e) => setFilter({ ...filter, to: e.target.value || undefined })} />
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground" role="status">
        <span translate="no">
          {filtering ? t("{entries} of {total}", { entries: entryCount(entries.length), total: group.entries.length.toLocaleString(locale()) }) : entryCount(entries.length)} · {t("{amount} spent", { amount: formatMoney(stats.total, group.currency) })}
        </span>
        {filtering && (
          <Button variant="ghost" size="sm" onClick={() => setFilter({})}>
            <X /> Clear filters
          </Button>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No entries match these filters.</p>
      ) : (
        <div className="space-y-5">
          {days.map((day) => (
            <section key={day.date}>
              <h3 className="mb-1.5 px-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">{formatDate(day.date)}</h3>
              <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                {day.entries.map((e) => (
                  <EntryRow key={e.id} entry={e} group={group} onEdit={onEdit} onDuplicate={onDuplicate} onDelete={onDelete} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function EntryRow({
  entry,
  group,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  entry: Entry;
  group: Group;
  onEdit: (entry: Entry) => void;
  onDuplicate: (entry: Entry) => void;
  onDelete: (entry: Entry) => void;
}) {
  const r = computeEntry(entry, group);
  const foreign = entry.currency !== group.currency;
  return (
    <li className="flex items-center">
      <button
        type="button"
        onClick={() => onEdit(entry)}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-start outline-none hover:bg-muted/50 focus-visible:bg-muted/70"
      >
        <EntryIcon entry={entry} />
        <span className="min-w-0 flex-1">
          <span translate="no" className="block truncate font-medium">{entry.description}</span>
          <span className="block truncate text-xs text-muted-foreground">
            <span translate="no">{entrySubtitle(entry, group)}</span>
            {entry.kind === "expense" && <span className="max-sm:hidden"> · {categoryOf(entry.category).label}</span>}
          </span>
        </span>
        <span className="shrink-0 text-end">
          <Money
            value={entry.kind === "income" ? -entry.amount : entry.amount}
            currency={entry.currency}
            className={cn("block font-medium", entry.kind === "income" && "text-pos", entry.kind === "transfer" && "text-muted-foreground")}
          />
          {foreign && <Money value={r.totalGroup} currency={group.currency} className="block text-xs text-muted-foreground" />}
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-lg" className="mr-1 size-11 shrink-0 text-muted-foreground" aria-label={t("Actions for {name}", { name: entry.description })}>
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onSelect={() => onEdit(entry)}>
            <Pencil /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onDuplicate(entry)}>
            <Copy /> Duplicate
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => onDelete(entry)}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
