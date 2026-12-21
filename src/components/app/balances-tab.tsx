"use client";

import { t } from "@/i18n";

import { useMemo } from "react";
import { CheckCircle2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { computeBalances, memberBreakdown, type Breakdown } from "@/lib/split/compute";
import { sortEntries } from "@/lib/split/stats";
import type { Entry, Group } from "@/lib/split/types";
import { cn } from "@/lib/utils";
import { Avatar, EntryIcon, Money, formatDate } from "./shared";

function Line({ label, value, currency, hint }: { label: string; value: number; currency: string; hint?: string }) {
  return (
    <div className="flex items-baseline gap-2 py-1">
      <span>
        {label}
        {hint && <span className="ml-1.5 text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className="leader" />
      <Money value={value} currency={currency} signed tone />
    </div>
  );
}

function BreakdownView({ b, group, name, onEdit }: { b: Breakdown; group: Group; name: string; onEdit: (entry: Entry) => void }) {
  const order = new Map(sortEntries(b.lines.map((l) => l.entry)).map((e, i) => [e.id, i]));
  const lines = [...b.lines].sort((x, y) => order.get(x.entry.id)! - order.get(y.entry.id)!);
  const c = group.currency;
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-muted/50 p-3 text-sm">
        <div className="mb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">How this balance adds up</div>
        <Line label="Paid for the group" value={b.paid} currency={c} />
        <Line label={t("{name}'s share of expenses", { name })} value={-b.share} currency={c} />
        {(b.sent > 0 || b.received > 0) && (
          <>
            <Line label="Repayments sent" value={b.sent} currency={c} />
            <Line label="Repayments received" value={-b.received} currency={c} />
          </>
        )}
        {(b.incomeHeld > 0 || b.incomeShare > 0) && (
          <>
            <Line label="Income and refunds collected" value={-b.incomeHeld} currency={c} hint="held for the group" />
            <Line label="Share of income and refunds" value={b.incomeShare} currency={c} />
          </>
        )}
        <div className="mt-1 flex items-baseline gap-2 border-t border-dashed border-foreground/25 pt-2 font-semibold">
          <span>Balance</span>
          <span className="leader" />
          <Money value={b.net} currency={c} signed tone />
        </div>
      </div>
      {lines.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {lines.map((l) => (
            <li key={l.entry.id}>
              <button type="button" onClick={() => onEdit(l.entry)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-start outline-none hover:bg-muted/50 focus-visible:bg-muted/70">
                <EntryIcon entry={l.entry} className="size-8" />
                <span className="min-w-0 flex-1">
                  <span translate="no" className="block truncate text-sm font-medium">{l.entry.description}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {formatDate(l.entry.date)}
                    {l.entry.kind === "transfer" && (l.paid > 0 ? " · sent" : " · received")}
                    {l.entry.kind === "income" && (l.paid > 0 ? " · collected" : " · share of income")}
                  </span>
                </span>
                {l.entry.kind === "expense" && (
                  <span className="shrink-0 text-right text-xs text-muted-foreground max-sm:hidden">
                    paid <Money value={l.paid} currency={c} /> · share <Money value={l.share} currency={c} />
                  </span>
                )}
                <Money value={l.net} currency={c} signed tone className="w-24 shrink-0 text-right text-sm font-medium" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BalancesTab({ group, onEdit }: { group: Group; onEdit: (entry: Entry) => void }) {
  const balances = useMemo(() => computeBalances(group), [group]);
  const breakdowns = useMemo(() => new Map(group.members.map((m) => [m.id, memberBreakdown(group, m.id)])), [group]);
  const largest = Math.max(1, ...Object.values(balances).map(Math.abs));
  const sum = Object.values(balances).reduce((a, b) => a + b, 0);
  const settled = Object.values(balances).every((v) => v === 0);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Green is owed money by the group, coral owes the group. Open a person to see how their balance came about.
      </p>
      <Accordion type="multiple" className="overflow-hidden rounded-xl border bg-card">
        {group.members.map((m, i) => {
          const v = balances[m.id] ?? 0;
          const share = Math.round((Math.abs(v) / largest) * 50);
          return (
            <AccordionItem key={m.id} value={m.id}>
              <AccordionTrigger className="min-h-16 items-center px-3 py-2.5 hover:bg-muted/40 hover:no-underline">
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={m.name} index={i} className="size-10 text-sm" />
                  <span className="min-w-0 flex-1">
                    <span translate="no" className="block truncate text-base font-medium">{m.name}</span>
                    <span className={cn("block text-xs font-normal", v > 0 ? "text-pos" : v < 0 ? "text-neg" : "text-muted-foreground")}>
                      {v > 0 ? "is owed" : v < 0 ? "owes" : "settled up"}
                    </span>
                    {/* Diverging bar: left of centre owes, right of centre is owed. */}
                    <span className="relative mt-1.5 block h-1.5 w-full max-w-64 rounded-full bg-muted" aria-hidden="true">
                      <span className="absolute inset-y-0 left-1/2 w-px bg-foreground/30" />
                      {v !== 0 && (
                        <span
                          className={cn("absolute inset-y-0 rounded-full", v > 0 ? "left-1/2 bg-pos" : "right-1/2 bg-neg")}
                          style={{ width: `${Math.max(2, share)}%` }}
                        />
                      )}
                    </span>
                  </span>
                  <Money value={v} currency={group.currency} signed tone className="shrink-0 text-base font-medium" />
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-3 pb-4">
                <BreakdownView b={breakdowns.get(m.id)!} group={group} name={m.name} onEdit={onEdit} />
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground" role="status">
        <CheckCircle2 className={cn("size-4", sum === 0 ? "text-pos" : "text-neg")} />
        {settled ? "Everyone is settled up." : "All balances add up to "}
        {!settled && <Money value={sum} currency={group.currency} className="font-medium text-foreground" />}
        {!settled && <span>, as they should.</span>}
      </p>
    </div>
  );
}
