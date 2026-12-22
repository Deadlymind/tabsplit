"use client";

import { type ReactNode, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { t } from "@/i18n";
import { categoryOf } from "@/lib/split/categories";
import { computeEntry } from "@/lib/split/compute";
import { today } from "@/lib/split/ids";
import { formatMoney, signedMoney } from "@/lib/split/money";
import { countPhrase } from "@/lib/split/presentation";
import { type Stats, sortEntries } from "@/lib/split/stats";
import type { Balances, Group, Transfer } from "@/lib/split/types";
import { listOf, shortDay } from "@/parts/labels";
import { useLocale } from "@/use-locale";
import { entryLine, nameIn } from "./words";
import "./print.css";

/** True while the page is being printed, also by the menu of the browser. */
function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // The browser takes the page as it is the moment this returns.
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    const paper = window.matchMedia("print");
    const change = () => (paper.matches ? before() : after());
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    paper.addEventListener("change", change);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      paper.removeEventListener("change", change);
    };
  }, []);
  return printing;
}

const Table = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2>{title}</h2>
    <table>
      <tbody>{children}</tbody>
    </table>
  </section>
);

type Props = { group: Group; balances: Balances; payments: Transfer[]; stats: Stats };

/** The group on paper: who owes whom first, then where the money went, then every entry. */
export function PrintSheet(props: Props) {
  return usePrinting() ? <Sheet {...props} /> : null;
}

function Sheet({ group, balances, payments, stats }: Props) {
  const lang = useLocale();
  const name = nameIn(group);
  const money = (amount: number) => formatMoney(amount, group.currency);
  const entries = sortEntries(group.entries).reverse();
  return (
    <div className="sheet" translate="no" lang={lang}>
      <header>
        <h1>{group.name}</h1>
        <p>{listOf(group.members.map((member) => member.name), lang)}</p>
        <p>
          <b>{t("{amount} spent", { amount: money(stats.total) })}</b>
          <span>{t("Printed on {date}", { date: shortDay(today(), lang) })}</span>
        </p>
      </header>
      <div className="sheet-pair">
        <Table title={t("Payments to settle up")}>
          {payments.length ? (
            payments.map((payment) => (
              <tr key={`${payment.from} ${payment.to}`}>
                <td>{t("{from} pays {to}", { from: name(payment.from), to: name(payment.to) })}</td>
                <td>{money(payment.amount)}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td>{t("Everyone is settled up.")}</td>
            </tr>
          )}
        </Table>
        <Table title={t("Balances")}>
          {group.members.map((member) => (
            <tr key={member.id}>
              <td>{member.name}</td>
              <td>{signedMoney(balances[member.id] ?? 0, group.currency)}</td>
            </tr>
          ))}
        </Table>
      </div>
      {stats.byCategory.length > 0 && (
        <Table title={t("Spending by category")}>
          {stats.byCategory.map((one) => (
            <tr key={one.category}>
              <td>{t(categoryOf(one.category).label)}</td>
              <td>{money(one.total)}</td>
            </tr>
          ))}
        </Table>
      )}
      {entries.length > 0 && (
        <Table title={`${t("All entries")} (${countPhrase(entries.length, "{count} entry", "{count} entries")})`}>
          {entries.map((entry) => (
            <tr key={entry.id}>
              <td className="sheet-day">{shortDay(entry.date, lang)}</td>
              <td>
                <b>{entry.description}</b>
                <span>{entryLine(entry, group)}</span>
                {entry.note && <span>{entry.note}</span>}
              </td>
              <td>
                {entry.kind === "income" ? signedMoney(-entry.amount, entry.currency) : formatMoney(entry.amount, entry.currency)}
                {entry.currency !== group.currency && <span>{money(computeEntry(entry, group).totalGroup)}</span>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <footer>{t("Made with TabSplit. Figures are arithmetic only; no money was moved by the app.")}</footer>
    </div>
  );
}
