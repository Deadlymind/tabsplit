"use client";

import { rtl, t as tr } from "@/i18n";
import { useLocale } from "@/use-locale";

import { categoryOf } from "@/lib/split/categories";
import { computeBalances, computeEntry } from "@/lib/split/compute";
import { today } from "@/lib/split/ids";
import { formatMoney } from "@/lib/split/money";
import { settle } from "@/lib/split/settle";
import { computeStats, sortEntries } from "@/lib/split/stats";
import type { Group } from "@/lib/split/types";
import { entrySubtitle } from "./activity-tab";
import { formatDate, memberLookup } from "./shared";

/** Plain black-on-white summary that only shows on paper (or in "Save as PDF"). */
export function PrintSummary({ group }: { group: Group }) {
  const lang = useLocale();
  const who = memberLookup(group);
  const balances = computeBalances(group);
  const transfers = settle(
    balances,
    group.members.map((m) => m.id),
  );
  const stats = computeStats(group);
  const money = (v: number) => formatMoney(v, group.currency);
  const th = "border-b border-black/40 py-1.5 pe-3 text-start font-semibold";
  const td = "border-b border-black/15 py-1.5 pe-3 align-top";
  return (
    <div translate="no" lang={lang} dir={rtl() ? "rtl" : "ltr"} className="hidden [overflow-wrap:anywhere] text-[11pt] leading-snug text-black print:block">
      <h1 className="text-2xl font-bold">
        {group.emoji} <bdi translate="no">{group.name}</bdi>
      </h1>
      <p className="mt-1 text-sm">
        <bdi>{group.members.map((m) => m.name).join(", ")}</bdi> · {tr("Expenses and refunds: {count}", { count: stats.count.toLocaleString(lang) })} · {tr("{amount} spent", { amount: money(stats.total) })} · {tr("printed {date}", { date: formatDate(today()) })}
      </p>

      <h2 className="mt-6 mb-1 text-base font-bold">{tr("Balances")}</h2>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className={th}>{tr("Person")}</th>
            <th className={th}>{tr("Status")}</th>
            <th className={`${th} text-right`}>{tr("Balance")}</th>
          </tr>
        </thead>
        <tbody>
          {group.members.map((m) => {
            const v = balances[m.id] ?? 0;
            return (
              <tr key={m.id}>
                <td translate="no" className={td}>{m.name}</td>
                <td className={td}>{tr(v > 0 ? "is owed" : v < 0 ? "owes" : "settled up")}</td>
                <td dir="ltr" className={`${td} num text-right`}>{v < 0 ? "−" : v > 0 ? "+" : ""}{money(Math.abs(v))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <h2 className="mt-6 mb-1 text-base font-bold">{tr("Payments to settle up")}</h2>
      {transfers.length === 0 ? (
        <p className="text-sm">{tr("Everyone is settled up.")}</p>
      ) : (
        <table className="w-full border-collapse text-sm">
          <tbody>
            {transfers.map((t) => (
              <tr key={`${t.from}-${t.to}`}>
                <td className={td}>
                  {tr("{from} pays {to}", { from: who.name(t.from), to: who.name(t.to) })}
                </td>
                <td dir="ltr" className={`${td} num text-right`}>{money(t.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="mt-6 mb-1 text-base font-bold">{tr("Spending by category")}</h2>
      <table className="w-full border-collapse text-sm">
        <tbody>
          {stats.byCategory.map((c) => (
            <tr key={c.category}>
              <td className={td}>{tr(categoryOf(c.category).label)}</td>
              <td dir="ltr" className={`${td} num text-right`}>{money(c.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mt-6 mb-1 text-base font-bold">{tr("All entries")}</h2>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className={th}>{tr("Date")}</th>
            <th className={th}>{tr("Entry")}</th>
            <th className={`${th} text-right`}>{tr("Amount")}</th>
          </tr>
        </thead>
        <tbody>
          {sortEntries(group.entries)
            .reverse()
            .map((e) => {
              const r = computeEntry(e, group);
              return (
                <tr key={e.id} className="break-inside-avoid">
                  <td className={td}>{lang === "en" ? e.date : formatDate(e.date)}</td>
                  <td className={td}>
                    <div translate="no" className="font-medium">{e.description}</div>
                    <div className="text-xs">{entrySubtitle(e, group)}</div>
                  </td>
                  <td dir="ltr" className={`${td} num text-right whitespace-nowrap`}>
                    {e.kind === "income" ? "−" : ""}
                    {formatMoney(e.amount, e.currency)}
                    {e.currency !== group.currency && <div className="text-xs">{money(r.totalGroup)}</div>}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
      <p className="mt-6 text-xs">{tr("Made with TabSplit. Figures are arithmetic only; no money was moved by the app.")}</p>
    </div>
  );
}
