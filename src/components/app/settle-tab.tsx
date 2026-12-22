"use client";

import { t as tr } from "@/i18n";
import { countPhrase } from "@/lib/split/presentation";
import { useLocale } from "@/use-locale";

import { useMemo } from "react";
import { ArrowRight, Check, PartyPopper } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { memberColor } from "@/lib/split/categories";
import { computeBalances } from "@/lib/split/compute";
import { newId, today } from "@/lib/split/ids";
import { formatMoney } from "@/lib/split/money";
import { EXACT_LIMIT, settle } from "@/lib/split/settle";
import type { Entry, Group, Transfer } from "@/lib/split/types";
import { removeEntry, saveEntry } from "@/lib/store";
import { Avatar, LiveMessage, Money, memberLookup } from "./shared";

/**
 * Debtors on the left, creditors on the right, one band per suggested payment.
 * Band thickness follows the amount. The list below says the same thing in words.
 */
function SettleDiagram({ group, transfers }: { group: Group; transfers: Transfer[] }) {
  const who = useMemo(() => memberLookup(group), [group]);
  const layout = useMemo(() => {
    const W = 360;
    const NODE = 10;
    const GAP = 14;
    const MIN = 22;
    const leftX = 118;
    const rightX = W - 118 - NODE;
    const out = new Map<string, number>();
    const inn = new Map<string, number>();
    for (const t of transfers) {
      out.set(t.from, (out.get(t.from) ?? 0) + t.amount);
      inn.set(t.to, (inn.get(t.to) ?? 0) + t.amount);
    }
    const total = transfers.reduce((a, t) => a + t.amount, 0);
    const rows = Math.max(out.size, inn.size);
    const usable = Math.max(120, rows * 46);
    const column = (side: Map<string, number>) => {
      const ids = [...side.keys()].sort((a, b) => who.index(a) - who.index(b));
      const heights = ids.map((id) => Math.max(MIN, (side.get(id)! / total) * usable));
      const nodes = new Map<string, { y: number; h: number; total: number; used: number }>();
      let y = 0;
      ids.forEach((id, i) => {
        nodes.set(id, { y, h: heights[i], total: side.get(id)!, used: 0 });
        y += heights[i] + GAP;
      });
      return { ids, nodes, height: y - GAP };
    };
    const left = column(out);
    const right = column(inn);
    const H = Math.max(left.height, right.height);
    const offset = (c: { height: number }) => (H - c.height) / 2;
    const bands = transfers.map((t) => {
      const a = left.nodes.get(t.from)!;
      const b = right.nodes.get(t.to)!;
      const ha = (t.amount / a.total) * a.h;
      const hb = (t.amount / b.total) * b.h;
      const y1 = offset(left) + a.y + a.used;
      const y2 = offset(right) + b.y + b.used;
      a.used += ha;
      b.used += hb;
      const x1 = leftX + NODE;
      const mid = (x1 + rightX) / 2;
      const d = `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${rightX} ${y2} L${rightX} ${y2 + hb} C${mid} ${y2 + hb} ${mid} ${y1 + ha} ${x1} ${y1 + ha} Z`;
      return { key: `${t.from}-${t.to}`, d, color: memberColor(who.index(t.from)) };
    });
    return { W, H, NODE, leftX, rightX, left, right, bands, offset };
  }, [transfers, who]);

  const { W, H, NODE, leftX, rightX, left, right, bands, offset } = layout;
  const label = transfers.map((t) => `${tr("{from} pays {to}", { from: who.name(t.from), to: who.name(t.to) })} ${formatMoney(t.amount, group.currency)}`).join("; ");
  const clip = (s: string) => (s.length > 13 ? `${s.slice(0, 12)}…` : s);
  return (
    <svg direction="ltr" viewBox={`-2 -8 ${W + 4} ${H + 16}`} className="mx-auto block w-full max-w-lg" role="img" aria-label={`${tr("Diagram of suggested payments.")} ${label}`}>
      {bands.map((b) => (
        <path key={b.key} d={b.d} fill={b.color} opacity="0.32" />
      ))}
      {left.ids.map((id) => {
        const n = left.nodes.get(id)!;
        const y = offset(left) + n.y;
        return (
          <g key={id}>
            <rect x={leftX} y={y} width={NODE} height={n.h} rx="3" fill={memberColor(who.index(id))} />
            <text x={leftX - 8} y={y + n.h / 2 - 2} textAnchor="end" className="fill-foreground text-[12px] font-medium">
              {clip(who.name(id))}
            </text>
            <text x={leftX - 8} y={y + n.h / 2 + 11} textAnchor="end" className="num fill-neg text-[10.5px]">
              −{formatMoney(n.total, group.currency)}
            </text>
          </g>
        );
      })}
      {right.ids.map((id) => {
        const n = right.nodes.get(id)!;
        const y = offset(right) + n.y;
        return (
          <g key={id}>
            <rect x={rightX} y={y} width={NODE} height={n.h} rx="3" fill={memberColor(who.index(id))} />
            <text x={rightX + NODE + 8} y={y + n.h / 2 - 2} className="fill-foreground text-[12px] font-medium">
              {clip(who.name(id))}
            </text>
            <text x={rightX + NODE + 8} y={y + n.h / 2 + 11} className="num fill-pos text-[10.5px]">
              +{formatMoney(n.total, group.currency)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** The transfer that "Mark as paid" records. */
function settlementEntry(group: Group, t: Transfer, description: string): Entry {
  const now = Date.now();
  return {
    id: newId(),
    kind: "transfer",
    description,
    amount: t.amount,
    currency: group.currency,
    rate: 1,
    date: today(),
    category: "other",
    payers: [{ memberId: t.from, amount: t.amount }],
    split: { type: "exact", amounts: { [t.to]: t.amount } },
    note: tr("Settle up"),
    createdAt: now,
    updatedAt: now,
  };
}

export function SettleTab({ group }: { group: Group }) {
  const who = useMemo(() => memberLookup(group), [group]);
  useLocale();
  const balances = useMemo(() => computeBalances(group), [group]);
  const transfers = useMemo(
    () =>
      settle(
        balances,
        group.members.map((m) => m.id),
      ),
    [balances, group.members],
  );
  const open = Object.values(balances).filter((v) => v !== 0).length;

  function markPaid(t: Transfer) {
    const description = () => tr("{from} paid {to}", { from: who.name(t.from), to: who.name(t.to) });
    const entry = settlementEntry(group, t, description());
    saveEntry(group.id, entry);
    toast.success(<LiveMessage render={() => `${tr("Recorded:")} ${description()} ${formatMoney(t.amount, group.currency)}`} />, {
      duration: 8000,
      action: { label: "Undo", onClick: () => removeEntry(group.id, entry.id) },
    });
  }

  if (transfers.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed p-10 text-center">
        <PartyPopper className="mx-auto size-8 text-brand-ink" />
        <p className="mt-3 font-heading text-lg font-bold">All settled up</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
          {group.entries.length === 0 ? "Add some expenses and the payments needed to settle them will appear here." : "Nobody owes anybody anything in this group."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        {transfers.length === 1 ? tr("One payment settles everything") : countPhrase(transfers.length, "{count} payment settles everything", "{count} payments settle everything")}
        {tr(open <= EXACT_LIMIT ? `. That is the fewest possible for ${open === 2 ? "these two" : `the ${open} people with an open balance`}.` : ". For larger groups, fewer payments may be possible.")}{" "}
        {tr("Pay each other however you like, then mark the payment as paid here.")}
      </p>

      <ul className="space-y-2">
        {transfers.map((t) => (
          <li key={`${t.from}-${t.to}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card p-3">
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <Avatar name={who.name(t.from)} index={who.index(t.from)} />
              <span translate="no" className="min-w-0 truncate font-medium">{who.name(t.from)}</span>
              <ArrowRight className="rtl:rotate-180 size-4 shrink-0 text-muted-foreground" aria-label="pays" />
              <Avatar name={who.name(t.to)} index={who.index(t.to)} />
              <span translate="no" className="min-w-0 truncate font-medium">{who.name(t.to)}</span>
            </span>
            <Money value={t.amount} currency={group.currency} className="text-lg font-medium" />
            <Button
              variant="outline"
              className="h-11 max-sm:w-full"
              aria-label={tr("Mark {from} paying {to} as paid", { from: who.name(t.from), to: who.name(t.to) })}
              onClick={() => markPaid(t)}
            >
              <Check /> Mark as paid
            </Button>
          </li>
        ))}
      </ul>

      <div className="rounded-xl border bg-card p-3 sm:p-5">
        <SettleDiagram group={group} transfers={transfers} />
        <p className="mt-2 text-center text-xs text-muted-foreground">Who pays whom. Thicker bands are larger payments.</p>
      </div>

      <p className="text-xs text-muted-foreground">
        TabSplit only does the arithmetic. It never moves money and does not connect to banks or payment apps. “Mark as paid” records a transfer in this group, which you can
        edit or delete in the activity list.
      </p>
    </div>
  );
}
