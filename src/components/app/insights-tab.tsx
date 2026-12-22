"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

import { useMemo } from "react";
import { categoryOf, memberColor } from "@/lib/split/categories";
import { computeStats, type Stats } from "@/lib/split/stats";
import type { Group } from "@/lib/split/types";
import { Glyph, Money, formatMonth } from "./shared";

function Card({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5">
      <h3 className="font-heading text-base font-bold">{title}</h3>
      {note && <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-3 sm:p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-lg font-medium [overflow-wrap:anywhere] sm:text-xl">{children}</div>
    </div>
  );
}

/** Ring chart of spending by category. Only positive totals get a slice. */
function Donut({ stats, currency }: { stats: Stats; currency: string }) {
  const slices = stats.byCategory.filter((c) => c.total > 0);
  const total = slices.reduce((a, c) => a + c.total, 0);
  const R = 42;
  const C = 2 * Math.PI * R;
  const arcs = slices.reduce<{ category: string; length: number; start: number }[]>((acc, c) => {
    const start = acc.length > 0 ? acc[acc.length - 1].start + acc[acc.length - 1].length : 0;
    return [...acc, { category: c.category, length: (c.total / total) * C, start }];
  }, []);
  return (
    <div className="relative mx-auto size-44 shrink-0">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={t("Spending by category")}>
        <circle cx="50" cy="50" r={R} fill="none" strokeWidth="13" className="stroke-muted" />
        {arcs.map((a) => (
          <circle
            key={a.category}
            cx="50"
            cy="50"
            r={R}
            fill="none"
            strokeWidth="13"
            stroke={categoryOf(a.category).color}
            strokeDasharray={`${Math.max(0, a.length - (arcs.length > 1 ? 1 : 0))} ${C}`}
            strokeDashoffset={-a.start}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] text-muted-foreground">Total</span>
        <Money value={stats.total} currency={currency} className="text-sm font-medium" />
      </div>
    </div>
  );
}

export function InsightsTab({ group }: { group: Group }) {
  const lang = useLocale();
  const stats = useMemo(() => computeStats(group), [group]);
  const c = group.currency;
  if (stats.count === 0) {
    return <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">Totals and charts appear once the group has expenses.</p>;
  }
  const maxCategory = Math.max(1, ...stats.byCategory.map((x) => Math.abs(x.total)));
  const maxMember = Math.max(1, ...stats.byMember.flatMap((m) => [Math.abs(m.paid), Math.abs(m.share)]));
  const maxMonth = Math.max(1, ...stats.byMonth.map((m) => Math.abs(m.total)));
  const perPerson = group.members.length > 0 ? Math.round(stats.total / group.members.length) : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <Stat label="Total spent">
          <Money value={stats.total} currency={c} />
        </Stat>
        <Stat label="Average per person">
          <Money value={perPerson} currency={c} />
        </Stat>
        <Stat label="Expenses and refunds">
          <span className="num">{stats.count.toLocaleString(lang)}</span>
        </Stat>
        <Stat label="Biggest category">{stats.byCategory[0] ? categoryOf(stats.byCategory[0].category).label : "–"}</Stat>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="By category" note="Expenses minus refunds. Transfers between members are not spending.">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <Donut stats={stats} currency={c} />
            <ul className="min-w-0 flex-1 space-y-2.5">
              {stats.byCategory.map((x) => {
                const cat = categoryOf(x.category);
                return (
                  <li key={x.category}>
                    <div className="flex items-center gap-2 text-sm">
                      <Glyph name={x.category} className="size-4 shrink-0" style={{ color: cat.color }} />
                      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{cat.label}</span>
                      <span className="text-xs text-muted-foreground">{stats.total > 0 ? (x.total / stats.total).toLocaleString(lang, { style: "percent" }) : ""}</span>
                      <Money value={x.total} currency={c} className="font-medium" />
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${Math.max(1, (Math.abs(x.total) / maxCategory) * 100)}%`, backgroundColor: cat.color }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </Card>

        <Card title="By person" note="What each person paid, next to their share of the spending.">
          <ul className="space-y-4">
            {stats.byMember.map((m, i) => {
              const member = group.members.find((x) => x.id === m.memberId)!;
              const color = memberColor(i);
              return (
                <li key={m.memberId}>
                  <div translate="no" className="text-sm font-medium">{member.name}</div>
                  <div className="mt-1.5 grid grid-cols-[fit-content(35%)_1fr_auto] [overflow-wrap:anywhere] items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span>Paid</span>
                    <div className="h-2.5 rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${(Math.abs(m.paid) / maxMember) * 100}%`, backgroundColor: color }} />
                    </div>
                    <Money value={m.paid} currency={c} className="text-foreground" />
                    <span>Share</span>
                    <div className="h-2.5 rounded-full bg-muted">
                      <div className="h-full rounded-full opacity-45" style={{ width: `${(Math.abs(m.share) / maxMember) * 100}%`, backgroundColor: color }} />
                    </div>
                    <Money value={m.share} currency={c} className="text-foreground" />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card title="Month by month">
        <div className="flex h-40 items-end gap-2 overflow-x-auto pb-1" role="img" aria-label="Spending per month">
          {stats.byMonth.map((m) => (
            <div key={m.month} className="flex h-full min-w-12 flex-1 flex-col items-center justify-end gap-1">
              <span className="num text-[10px] whitespace-nowrap text-muted-foreground">
                <Money value={m.total} currency={c} />
              </span>
              <div className="flex w-full max-w-16 flex-col-reverse overflow-hidden rounded-t-md" style={{ height: `${Math.max(3, (Math.abs(m.total) / maxMonth) * 100)}%` }}>
                {Object.entries(m.byCategory)
                  .filter(([, v]) => v > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([cat, v]) => (
                    <div key={cat} style={{ flexGrow: v, backgroundColor: categoryOf(cat).color }} title={t(categoryOf(cat).label)} />
                  ))}
              </div>
              <span className="text-[11px] whitespace-nowrap text-muted-foreground">{formatMonth(m.month, true)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-96 text-sm">
            <thead>
              <tr className="border-b text-start text-xs text-muted-foreground">
                <th className="py-2 pr-3 font-medium">Month</th>
                <th className="py-2 pr-3 text-right font-medium">Entries</th>
                <th className="py-2 pr-3 font-medium">Top category</th>
                <th className="py-2 text-right font-medium">Spent</th>
              </tr>
            </thead>
            <tbody>
              {[...stats.byMonth].reverse().map((m) => {
                const top = Object.entries(m.byCategory).sort((a, b) => b[1] - a[1])[0];
                return (
                  <tr key={m.month} className="border-b last:border-0">
                    <td className="py-2 pr-3">{formatMonth(m.month)}</td>
                    <td className="num py-2 pr-3 text-right">{m.count.toLocaleString(lang)}</td>
                    <td className="py-2 pr-3">{top ? categoryOf(top[0]).label : "–"}</td>
                    <td className="py-2 text-right">
                      <Money value={m.total} currency={c} className="font-medium" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 font-semibold">
                <td className="py-2 pr-3">Total</td>
                <td className="num py-2 pr-3 text-right">{stats.count.toLocaleString(lang)}</td>
                <td />
                <td className="py-2 text-right">
                  <Money value={stats.total} currency={c} />
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}
