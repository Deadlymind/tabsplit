"use client";

import { Minus, Plus } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { locale, t } from "@/i18n";
import type { Bill } from "@/lib/split/bill";
import { type EntryResult, fixRemainder, PERCENT_TOTAL } from "@/lib/split/compute";
import type { Draft } from "@/lib/split/draft";
import { newId } from "@/lib/split/ids";
import { formatMoney, seedFromId, shortMoney } from "@/lib/split/money";
import { sampleField } from "@/lib/split/presentation";
import type { Group, SplitType } from "@/lib/split/types";
import { HundredthsInput, MoneyInput } from "@/parts/amounts";
import { BillTable } from "@/table/BillTable";
import { MOST_IN_A_FORM } from "@/table/seats";
import { PeoplePicker } from "./People";
import { Remainder } from "./Remainder";

const WAYS: readonly { id: SplitType; label: string; hint: () => string }[] = [
  { id: "equal", label: "Equally", hint: () => t("The same for everyone who is chosen.") },
  { id: "exact", label: "Amounts", hint: () => t("Type what each person owes.") },
  { id: "percent", label: "Percent", hint: () => t("Percentages that add up to 100.") },
  { id: "shares", label: "Shares", hint: () => t("Weights: 2 shares pay twice as much as 1.") },
  { id: "itemized", label: "By dish", hint: () => t("Everyone pays for what they had. Tax and tip follow along.") },
];

type Props = {
  group: Group;
  draft: Draft;
  amount: number;
  result: EntryResult;
  set: (patch: Partial<Draft>, label?: string) => void;
  problem: ReactNode;
};

/** The bill of an itemised entry, laid on the table. */
function DishTable({ group, draft: d, set }: Pick<Props, "group" | "draft" | "set">) {
  // A bill that is still empty is written first and handed out afterwards.
  const [editing, setEditing] = useState(() => !d.items.some((item) => item.name.trim() || item.amount > 0));
  const shown = (id: string, name: string) => sampleField(group.id, d.id, "item", name, id);
  const bill: Bill = { id: d.id, title: d.description, currency: d.currency, people: group.members, payerId: d.payerId, dishes: d.items.map((item) => ({ ...item, name: shown(item.id, item.name) })), tax: d.tax, tip: d.tip };
  return (
    <BillTable
      bill={bill}
      editing={editing}
      onEditing={setEditing}
      mostAround={MOST_IN_A_FORM}
      onChange={(next, label) => {
        // A name that only stands there in translation is kept as it was written.
        const written = new Map(d.items.map((item) => [item.id, item.name]));
        const items = next.dishes.map((dish) => {
          const before = written.get(dish.id);
          return before !== undefined && shown(dish.id, before) === dish.name ? { ...dish, name: before } : dish;
        });
        set({ items: items.length ? items : [{ id: newId(), name: "", amount: 0, members: [] }], tax: next.tax, tip: next.tip }, label);
      }}
    />
  );
}

/** Who shares the entry, and how. What was typed for one way stays there while another one is looked at. */
export function SplitFields({ group, draft: d, amount, result, set, problem }: Props) {
  const id = useId();
  const ids = group.members.map((member) => member.id);
  const seed = seedFromId(d.id);
  const money = (value: number) => formatMoney(value, d.currency);
  const percent = (value: number) => (value / PERCENT_TOTAL).toLocaleString(locale(), { style: "percent", maximumFractionDigits: 2 });
  const sumOf = (values: Record<string, number>) => ids.reduce((sum, one) => sum + (values[one] ?? 0), 0);
  const shareOf = (one: string) => money(result.shares[one] ?? 0);
  return (
    <fieldset className="picker split">
      <legend>{d.kind === "income" ? t("Shared between") : t("Split")}</legend>
      <div className="segments split-ways">
        {WAYS.map((way) => (
          <label key={way.id}>
            <input type="radio" name={`${id}-way`} checked={d.splitType === way.id} onChange={() => set({ splitType: way.id })} />
            <span>{t(way.label)}</span>
          </label>
        ))}
      </div>
      <p className="hint">{WAYS.find((way) => way.id === d.splitType)?.hint()}</p>

      {d.splitType === "equal" && (
        <PeoplePicker
          many
          legend={t("Who shares it")}
          people={group.members}
          chosen={d.equalMembers}
          onChange={(equalMembers) => set({ equalMembers })}
          under={(one) => (d.equalMembers.includes(one) && amount > 0 ? shortMoney(result.shares[one] ?? 0, d.currency) : null)}
          aside={
            d.equalMembers.length < ids.length ? (
              <button type="button" className="text-button" data-once="" onClick={() => set({ equalMembers: ids })}>
                Everyone
              </button>
            ) : (
              <button type="button" className="text-button" data-once="" onClick={() => set({ equalMembers: [] })}>
                Nobody
              </button>
            )
          }
        />
      )}

      {d.splitType === "exact" && (
        <>
          <ul className="amounts">
            {group.members.map((member) => (
              <li key={member.id}>
                <label htmlFor={`${id}-${member.id}`} data-user-content="">
                  {member.name}
                </label>
                <MoneyInput id={`${id}-${member.id}`} value={d.exact[member.id] ?? 0} currency={d.currency} onValue={(value) => set({ exact: { ...d.exact, [member.id]: value } }, `owes ${member.id}`)} />
              </li>
            ))}
          </ul>
          <Remainder group={group} total={amount} sum={sumOf(d.exact)} fix={amount > 0 ? fixRemainder(d.exact, ids, amount, seed) : null} print={money} open={(left) => t("{amount} left to assign", { amount: left })} onFix={(exact) => set({ exact })} />
        </>
      )}

      {d.splitType === "percent" && (
        <>
          <ul className="amounts">
            {group.members.map((member) => (
              <li key={member.id}>
                <label htmlFor={`${id}-${member.id}`} data-user-content="">
                  {member.name}
                </label>
                <span className="sum">{sumOf(d.percents) === PERCENT_TOTAL ? shareOf(member.id) : money(Math.round((amount * (d.percents[member.id] ?? 0)) / PERCENT_TOTAL))}</span>
                <span className="percent-field">
                  <HundredthsInput id={`${id}-${member.id}`} value={d.percents[member.id] ?? 0} most={10 * PERCENT_TOTAL} onValue={(value) => set({ percents: { ...d.percents, [member.id]: value } }, `percent ${member.id}`)} />
                  <span aria-hidden="true">%</span>
                </span>
              </li>
            ))}
          </ul>
          <Remainder group={group} total={PERCENT_TOTAL} sum={sumOf(d.percents)} fix={fixRemainder(d.percents, ids, PERCENT_TOTAL, seed)} print={percent} open={(left) => t("{amount} left to assign", { amount: left })} onFix={(percents) => set({ percents })} />
        </>
      )}

      {d.splitType === "shares" && (
        <ul className="amounts">
          {group.members.map((member) => {
            const value = d.shares[member.id] ?? 0;
            const put = (next: number) => set({ shares: { ...d.shares, [member.id]: Math.max(0, next) } }, `shares ${member.id}`);
            return (
              <li key={member.id}>
                <label htmlFor={`${id}-${member.id}`} data-user-content="">
                  {member.name}
                </label>
                <span className="sum">{shareOf(member.id)}</span>
                <span className="share-field">
                  <button type="button" className="icon-button" disabled={value === 0} aria-label={t("One share fewer for {name}", { name: member.name })} onClick={() => put(value % 100 === 0 ? value - 100 : value - (value % 100))}>
                    <Minus size={18} strokeWidth={2.6} aria-hidden="true" />
                  </button>
                  <HundredthsInput id={`${id}-${member.id}`} value={value} onValue={put} />
                  <button type="button" className="icon-button" aria-label={t("One share more for {name}", { name: member.name })} onClick={() => put(value + 100 - (value % 100))}>
                    <Plus size={18} strokeWidth={2.6} aria-hidden="true" />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {d.splitType === "itemized" && <DishTable group={group} draft={d} set={set} />}
      {problem}
    </fieldset>
  );
}
