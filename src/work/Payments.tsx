"use client";

import { Check } from "lucide-react";
import { t } from "@/i18n";
import { newId, today } from "@/lib/split/ids";
import { formatMoney } from "@/lib/split/money";
import type { Entry, Group, Transfer } from "@/lib/split/types";
import { saveEntry } from "@/lib/store";
import { useLocale } from "@/use-locale";
import { done, nameIn } from "./words";

/** The repayment that "Mark as paid" writes down. */
function repayment(group: Group, payment: Transfer, description: string): Entry {
  const now = Date.now();
  return {
    id: newId(),
    kind: "transfer",
    description,
    amount: payment.amount,
    currency: group.currency,
    rate: 1,
    date: today(),
    category: "other",
    payers: [{ memberId: payment.from, amount: payment.amount }],
    split: { type: "exact", amounts: { [payment.to]: payment.amount } },
    note: t("Settle up"),
    createdAt: now,
    updatedAt: now,
  };
}

/** Who has to pay whom so that everyone is square. */
export function Payments({ group, payments }: { group: Group; payments: Transfer[] }) {
  useLocale();
  const name = nameIn(group);
  const pay = (payment: Transfer) => {
    const what = t("{from} paid {to}", { from: name(payment.from), to: name(payment.to) });
    saveEntry(group.id, repayment(group, payment, what), () => what);
    done(what, formatMoney(payment.amount, group.currency));
  };
  return (
    <ul className="payments">
      {payments.map((payment) => {
        const names = { from: name(payment.from), to: name(payment.to) };
        return (
          <li key={`${payment.from} ${payment.to}`}>
            <span translate="no">{t("{from} pays {to}", names)}</span>
            <b className="sum">{formatMoney(payment.amount, group.currency)}</b>
            <button type="button" className="btn btn-small" aria-label={`${t("Mark as paid")}: ${t("{from} pays {to}", names)}`} onClick={() => pay(payment)}>
              <Check size={17} strokeWidth={2.8} aria-hidden="true" />
              <span>Mark as paid</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
