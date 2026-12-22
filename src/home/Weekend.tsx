"use client";

import Link from "next/link";
import { useState } from "react";
import { t } from "@/i18n";
import { Knot } from "@/knot/Knot";
import { knotOf } from "@/knot/shape";
import { APP_PATH } from "@/lib/site";
import { computeBalances } from "@/lib/split/compute";
import { formatMoney, plainMoney } from "@/lib/split/money";
import { displayEntry } from "@/lib/split/presentation";
import { sampleGroup } from "@/lib/split/sample";
import { applyTransfers } from "@/lib/split/settle";
import { computeStats } from "@/lib/split/stats";
import type { Group } from "@/lib/split/types";
import { useLocale } from "@/use-locale";

const sample = sampleGroup(0);
/** The nine plain expenses of the sample group. The rest of it, a refund for example, would only lead away from the point. */
const WEEKEND: Group = { ...sample, entries: sample.entries.filter((entry) => entry.kind === "expense" && entry.currency === "EUR") };
const knot = knotOf(WEEKEND);
const balances = computeBalances(WEEKEND);
const after = applyTransfers(balances, knot.payments);
const stats = computeStats(WEEKEND);

export function Weekend() {
  useLocale();
  const [loose, setLoose] = useState(false);
  const money = (amount: number) => formatMoney(amount, WEEKEND.currency);
  const figures = (amount: number, sign = false) => plainMoney(amount, WEEKEND.currency, { sign });
  const name = (id: string) => WEEKEND.members.find((member) => member.id === id)?.name ?? "";
  return (
    <section className="weekend" aria-labelledby="weekend-title">
      <div className="weekend-field">
        <div className="wrap weekend-top">
          <div className="weekend-text">
            <h2 id="weekend-title">Four friends, nine expenses, one knot</h2>
            <p role="status">
              {loose ? t("The same weekend, untied: {count} payments are left, and then everyone is square.", { count: knot.payments.length }) : t("Every piece of twine is a small debt that one expense has left behind. After a long weekend there are {count} of them.", { count: knot.debts })}
            </p>
            <button type="button" className="btn btn-big btn-light" data-once="" onClick={() => setLoose(!loose)}>
              {loose ? t("Tangle it again") : t("Untie it")}
            </button>
          </div>
          <div className="weekend-knot">
            <Knot shape={knot} loose={loose} currency={WEEKEND.currency} />
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className="slip lit weekend-slip">
          <div>
            <h3>What was paid</h3>
            <ul className="weekend-list">
              {WEEKEND.entries.map((entry) => (
                <li key={entry.id}>
                  <span translate="no">{displayEntry(WEEKEND.id, entry).description}</span>
                  <span className="muted" translate="no">
                    {entry.payers.map((payer) => name(payer.memberId)).join(", ")}
                  </span>
                  <span className="sum">{money(entry.amount)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3>And that it adds up</h3>
            <table className="proof">
              <thead>
                <tr>
                  <th scope="col" translate="no">
                    {WEEKEND.currency}
                  </th>
                  <th scope="col">Paid</th>
                  <th scope="col">Share</th>
                  <th scope="col">Balance</th>
                  <th scope="col">After</th>
                </tr>
              </thead>
              <tbody>
                {stats.byMember.map(({ memberId, paid, share }) => (
                  <tr key={memberId}>
                    <th scope="row" translate="no">
                      {name(memberId)}
                    </th>
                    <td>{figures(paid)}</td>
                    <td>{figures(share)}</td>
                    <td>{figures(balances[memberId], true)}</td>
                    <td>{figures(after[memberId], true)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  <td>{figures(stats.byMember.reduce((sum, one) => sum + one.paid, 0))}</td>
                  <td>{figures(stats.byMember.reduce((sum, one) => sum + one.share, 0))}</td>
                  <td>{figures(Object.values(balances).reduce((sum, one) => sum + one, 0), true)}</td>
                  <td>{figures(Object.values(after).reduce((sum, one) => sum + one, 0), true)}</td>
                </tr>
              </tfoot>
            </table>
            <p className="proof-note">Amounts are kept as whole cents, so what was paid and what was shared is always the same sum, and after the payments nobody owes a thing. An odd cent does not always land on the same person.</p>
            <p>The sample group goes on from here, with snacks in pounds, a deposit that came back and a first repayment.</p>
            <Link href={`${APP_PATH}?sample=1`} className="btn">
              Explore the sample group
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
