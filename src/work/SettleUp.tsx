"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { t } from "@/i18n";
import { Knot } from "@/knot/Knot";
import { knotOf, MOST_SEATS } from "@/knot/shape";
import { memberBreakdown } from "@/lib/split/compute";
import { formatMoney, signedMoney } from "@/lib/split/money";
import { countPhrase } from "@/lib/split/presentation";
import { EXACT_LIMIT } from "@/lib/split/settle";
import { sortEntries } from "@/lib/split/stats";
import type { Balances, Entry, Group, Transfer } from "@/lib/split/types";
import { EntrySign, shortDay } from "@/parts/labels";
import { useLocale } from "@/use-locale";
import { Payments } from "./Payments";
import { paymentsTitle } from "./words";

function Sum({ children, amount, currency, total = false }: { children: string; amount: number; currency: string; total?: boolean }) {
  return (
    <div data-total={total || undefined}>
      <dt>{children}</dt>
      <dd className="sum" data-owed={amount > 0 || undefined} data-owes={amount < 0 || undefined}>
        {signedMoney(amount, currency)}
      </dd>
    </div>
  );
}

/** How the balance of one person came about, down to every entry. */
function Breakdown({ group, memberId, name, onEdit }: { group: Group; memberId: string; name: string; onEdit: (entry: Entry) => void }) {
  const { currency } = group;
  const sums = useMemo(() => memberBreakdown(group, memberId), [group, memberId]);
  const lines = useMemo(() => {
    const byEntry = new Map(sums.lines.map((line) => [line.entry.id, line]));
    return sortEntries(sums.lines.map((line) => line.entry)).flatMap((entry) => byEntry.get(entry.id) ?? []);
  }, [sums]);
  const role = (line: (typeof lines)[number]): string | null => {
    const paid = formatMoney(line.paid, currency);
    const share = formatMoney(line.share, currency);
    if (line.entry.kind === "expense") return line.paid && line.share ? t("Paid {paid}, share {share}", { paid, share }) : line.paid ? t("Paid {amount}", { amount: paid }) : t("Share {amount}", { amount: share });
    if (line.entry.kind === "transfer") return line.paid > 0 ? t("Repayment sent") : t("Repayment received");
    return line.paid > 0 ? t("Collected for the group") : t("Share of the money that came back");
  };
  return (
    <div className="breakdown">
      <dl>
        <Sum amount={sums.paid} currency={currency}>
          {t("Paid for the group")}
        </Sum>
        <Sum amount={-sums.share} currency={currency}>
          {t("{name}'s share of expenses", { name })}
        </Sum>
        {sums.sent > 0 && (
          <Sum amount={sums.sent} currency={currency}>
            {t("Repayments sent")}
          </Sum>
        )}
        {sums.received > 0 && (
          <Sum amount={-sums.received} currency={currency}>
            {t("Repayments received")}
          </Sum>
        )}
        {sums.incomeHeld > 0 && (
          <Sum amount={-sums.incomeHeld} currency={currency}>
            {t("Income and refunds collected")}
          </Sum>
        )}
        {sums.incomeShare > 0 && (
          <Sum amount={sums.incomeShare} currency={currency}>
            {t("Share of income and refunds")}
          </Sum>
        )}
        <Sum amount={sums.net} currency={currency} total>
          {t("Balance")}
        </Sum>
      </dl>
      {lines.length > 0 && (
        <ul>
          {lines.map((line) => (
            <li key={line.entry.id}>
              <button type="button" className="entry-main" onClick={() => onEdit(line.entry)}>
                <EntrySign entry={line.entry} size={34} />
                <span className="entry-what">
                  <b data-user-content="">{line.entry.description}</b>
                  <span translate="no">
                    {role(line)}, {shortDay(line.entry.date)}
                  </span>
                </span>{" "}
                <b className="sum" data-owed={line.net > 0 || undefined} data-owes={line.net < 0 || undefined}>
                  {signedMoney(line.net, currency)}
                </b>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Props = {
  group: Group;
  balances: Balances;
  payments: Transfer[];
  /** Whose balance is taken apart, and whether to bring it into view: somebody has just pressed that plate. */
  person: { id: string; goThere: boolean } | null;
  onPerson: (id: string | null) => void;
  onEdit: (entry: Entry) => void;
  onChat: () => void;
};

export function SettleUp({ group, balances, payments, person, onPerson, onEdit, onChat }: Props) {
  useLocale();
  const [loose, setLoose] = useState(false);
  const { currency, members } = group;
  const shape = useMemo(() => (members.length <= MOST_SEATS ? knotOf(group) : null), [group, members.length]);
  const open = Object.values(balances).filter(Boolean).length;
  useEffect(() => {
    if (!person?.goThere) return;
    const button = document.getElementById(`balance-${person.id}`);
    button?.scrollIntoView({ block: "center" });
    button?.focus({ preventScroll: true });
    // Only once: coming back to this part later does not scroll again.
    onPerson(person.id);
  }, [person, onPerson]);
  const most = Math.max(1, ...Object.values(balances).map(Math.abs));
  const sum = Object.values(balances).reduce((all, one) => all + one, 0);
  return (
    <div className="settle">
      <section className="settle-payments">
        {payments.length ? (
          <>
            <h2>{paymentsTitle(payments.length)}</h2>
            <Payments group={group} payments={payments} />
            <p className="hint">
              {open <= EXACT_LIMIT ? t("Fewer payments are not possible.") : t("With this many open balances, fewer payments may be possible.")} {t("Pay each other however you like, then mark the payment as paid. TabSplit only does the sums and never moves money.")}
            </p>
            <button type="button" className="btn" onClick={onChat}>
              Text for the group chat
            </button>
          </>
        ) : (
          <>
            <h2>All settled up</h2>
            <p>{group.entries.length ? t("Nobody owes anybody anything in this group.") : t("Add some expenses, and the payments that settle them appear here.")}</p>
          </>
        )}
      </section>
      {shape && shape.debts > 1 && payments.length > 0 && (
        <section className="settle-knot" aria-label={t("The debts as a knot")}>
          <div className="knot-frame">
            <Knot shape={shape} loose={loose} currency={currency} />
          </div>
          <div className="settle-untie">
            <p role="status">{loose ? t("What is left when everything that cancels out is gone.") : countPhrase(shape.debts, "The entries of this group have left {count} small debt behind.", "The entries of this group have left {count} small debts behind.")}</p>
            <button type="button" className="btn btn-light" data-once="" onClick={() => setLoose(!loose)}>
              {loose ? t("Tangle it again") : t("Untie it")}
            </button>
          </div>
        </section>
      )}
      <section className="balances" aria-labelledby="balances-title">
        <h2 id="balances-title">Balances</h2>
        <ul>
          {members.map((member) => {
            const balance = balances[member.id] ?? 0;
            const shown = person?.id === member.id;
            return (
              <li key={member.id} data-shown={shown || undefined}>
                <button type="button" className="balance" id={`balance-${member.id}`} aria-expanded={shown} data-once="" onClick={() => onPerson(shown ? null : member.id)}>
                  <b data-user-content="">{member.name}</b>
                  <span className="balance-bar" aria-hidden="true" data-owes={balance < 0 || undefined}>
                    <span style={{ inlineSize: `${(Math.abs(balance) / most) * 50}%` }} />
                  </span>
                  <span className="balance-sum">
                    <b className="sum" data-owed={balance > 0 || undefined} data-owes={balance < 0 || undefined}>
                      {signedMoney(balance, currency)}
                    </b>
                    <span>{balance > 0 ? t("is owed") : balance < 0 ? t("owes") : t("settled up")}</span>
                  </span>
                  <ChevronDown size={20} strokeWidth={2.4} aria-hidden="true" />
                </button>
                {shown && <Breakdown group={group} memberId={member.id} name={member.name} onEdit={onEdit} />}
              </li>
            );
          })}
        </ul>
        <p className="hint" role="status">
          {sum === 0 ? t("All balances add up to {amount}, as they should.", { amount: formatMoney(sum, currency) }) : t("These balances add up to {amount} and not to zero. Please check the entries.", { amount: formatMoney(sum, currency) })}
        </p>
      </section>
    </div>
  );
}
