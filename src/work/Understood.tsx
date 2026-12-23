"use client";

import { t } from "@/i18n";
import { categoryOf } from "@/lib/split/categories";
import { computeEntry } from "@/lib/split/compute";
import { type Draft, entryFromDraft } from "@/lib/split/draft";
import { formatMoney } from "@/lib/split/money";
import type { QuickEntry } from "@/lib/split/quick-entry";
import type { Every, Group } from "@/lib/split/types";
import { dayLabel, EntrySign, listOf } from "@/parts/labels";
import { useLocale } from "@/use-locale";

export const EVERY_LABEL: Record<Every, string> = { week: "Every week", fortnight: "Every two weeks", month: "Every month", year: "Every year" };

/** What was read from one line, before anything of it is saved. Guesses are marked, so nothing is taken over silently. */
export function Understood({ quick, draft, group }: { quick: QuickEntry; draft: Draft; group: Group }) {
  const lang = useLocale();
  const entry = entryFromDraft(draft, group);
  const name = (id: string) => group.members.find((member) => member.id === id)?.name ?? "";
  const said = (part: QuickEntry["read"][number]["part"]) => quick.read.some((one) => one.part === part);
  const result = computeEntry(entry, group);
  const shares = Object.entries(result.shares).filter(([, share]) => share > 0);
  const [least, most] = [Math.min(...shares.map(([, share]) => share)), Math.max(...shares.map(([, share]) => share))];
  const equal = most - least <= 1;
  const money = (amount: number) => formatMoney(amount, entry.currency);
  const everyone = shares.length === group.members.length && shares.length > 1;
  const converted = entry.currency !== group.currency && entry.rate > 0 ? result.totalGroup : null;
  const guess = <small>Guessed</small>;
  return (
    <div className="understood">
      <div className="understood-head">
        <EntrySign entry={entry} size={46} />
        <div>
          <b data-user-content={quick.description ? "" : undefined}>{quick.description || entry.description}</b>
          <span>{t(entry.kind === "transfer" ? "Transfer" : entry.kind === "income" ? "Income / refund" : categoryOf(entry.category).label)}</span>
        </div>
        {quick.amount === null ? <strong className="missing">How much?</strong> : <strong className="sum">{formatMoney(quick.amount, quick.currency)}</strong>}
      </div>
      <dl>
        {entry.kind === "transfer" ? (
          <>
            <dt>From</dt>
            <dd data-user-content="">{entry.payers.map((payer) => name(payer.memberId)).join(", ")}</dd>
            <dt>To</dt>
            <dd data-user-content="">{listOf(shares.map(([id]) => name(id)), lang)}</dd>
          </>
        ) : (
          <>
            <dt>{t(entry.kind === "income" ? "Received by" : "Paid by")}</dt>
            <dd>
              <span data-user-content="">{listOf(entry.payers.map((payer) => name(payer.memberId)), lang)}</span>
              {!said("payer") && guess}
            </dd>
            <dt>Shared by</dt>
            <dd>
              {everyone ? <span>Everyone</span> : <span data-user-content="">{listOf(shares.map(([id]) => name(id)), lang)}</span>}
              {quick.amount !== null && equal && shares.length > 1 && (
                <span className="muted" translate="no">
                  {least === most ? t("{amount} each", { amount: money(most) }) : t("{less} or {more} each", { less: money(least), more: money(most) })}
                </span>
              )}
              {quick.amount !== null && !equal && <span className="muted">{shares.map(([id, share]) => `${name(id)} ${money(share)}`).join(", ")}</span>}
            </dd>
          </>
        )}
        <dt>Date</dt>
        <dd>
          <span translate="no">{dayLabel(entry.date, lang)}</span>
        </dd>
        {draft.every && (
          <>
            <dt>Repeats</dt>
            <dd>{t(EVERY_LABEL[draft.every])}</dd>
          </>
        )}
        {entry.currency !== group.currency && (
          <>
            <dt>{t("Rate to {currency}", { currency: group.currency })}</dt>
            <dd>{converted === null ? <span className="missing">Not known yet</span> : <span>{t("Counts as {amount} in the group.", { amount: formatMoney(converted, group.currency) })}</span>}</dd>
          </>
        )}
      </dl>
      {quick.strangers.length > 0 && (
        <p className="problem">{t("Nobody here is called {names}.", { names: listOf(quick.strangers, lang) })}</p>
      )}
    </div>
  );
}
