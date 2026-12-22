"use client";

import { type ReactNode, useId } from "react";
import { t } from "@/i18n";
import { fixRemainder } from "@/lib/split/compute";
import type { Draft } from "@/lib/split/draft";
import { formatMoney, seedFromId } from "@/lib/split/money";
import type { Group } from "@/lib/split/types";
import { MoneyInput } from "@/parts/amounts";
import { listOf } from "@/parts/labels";
import { PeoplePicker } from "./People";
import { Remainder } from "./Remainder";
import { nameIn } from "./words";

type Set = (patch: Partial<Draft>, label?: string) => void;

export function Payers({ group, draft: d, amount, set, problem }: { group: Group; draft: Draft; amount: number; set: Set; problem: ReactNode }) {
  const id = useId();
  const legend = d.kind === "income" ? t("Received by") : t("Paid by");
  const ids = group.members.map((member) => member.id);
  if (d.payerMode === "single")
    return (
      <PeoplePicker
        legend={legend}
        people={group.members}
        chosen={[d.payerId]}
        onChange={([payerId]) => set({ payerId })}
        aside={
          <button type="button" className="text-button" data-once="" onClick={() => set({ payerMode: "multi", payerAmounts: Object.keys(d.payerAmounts).length > 1 ? d.payerAmounts : d.payerId && amount > 0 ? { [d.payerId]: amount } : {} })}>
            Several people
          </button>
        }
      >
        {problem}
      </PeoplePicker>
    );
  const total = ids.reduce((sum, one) => sum + (d.payerAmounts[one] ?? 0), 0);
  return (
    <fieldset className="picker">
      <legend>{legend}</legend>
      <div className="picker-aside">
        <button type="button" className="text-button" data-once="" onClick={() => set({ payerMode: "single", payerId: ids.find((one) => d.payerAmounts[one] > 0) ?? d.payerId })}>
          Just one person
        </button>
      </div>
      <ul className="amounts">
        {group.members.map((member) => (
          <li key={member.id}>
            <label htmlFor={`${id}-${member.id}`} data-user-content="">
              {member.name}
            </label>
            <MoneyInput id={`${id}-${member.id}`} value={d.payerAmounts[member.id] ?? 0} currency={d.currency} onValue={(value) => set({ payerAmounts: { ...d.payerAmounts, [member.id]: value } }, `paid ${member.id}`)} />
          </li>
        ))}
      </ul>
      <Remainder group={group} total={amount} sum={total} fix={amount > 0 ? fixRemainder(d.payerAmounts, ids, amount, seedFromId(d.id)) : null} print={(value) => formatMoney(value, d.currency)} open={(left) => t("{amount} still to account for", { amount: left })} onFix={(payerAmounts) => set({ payerAmounts })} />
      {problem}
    </fieldset>
  );
}

/** A repayment goes from one plate to another. */
export function TransferSides({ group, draft: d, set, problem }: { group: Group; draft: Draft; set: Set; problem: ReactNode }) {
  const name = nameIn(group);
  if (d.party) {
    const { split } = d.party;
    const to = split.type === "exact" ? Object.keys(split.amounts) : [];
    return (
      <div className="party">
        <p translate="no">{t("{from} paid {to}", { from: listOf(d.party.payers.map((payer) => name(payer.memberId))), to: listOf(to.map(name)) })}</p>
        <button type="button" className="text-button" onClick={() => set({ party: null })}>
          Make it between two people
        </button>
      </div>
    );
  }
  return (
    <>
      <PeoplePicker legend={t("From")} people={group.members} chosen={[d.payerId]} onChange={([payerId]) => set({ payerId, ...(payerId === d.toId ? { toId: d.payerId } : {}) })} />
      <PeoplePicker legend={t("To")} people={group.members} chosen={[d.toId]} onChange={([toId]) => set({ toId, ...(toId === d.payerId ? { payerId: d.toId } : {}) })}>
        {problem}
      </PeoplePicker>
      <p className="hint">This only records that the money changed hands. TabSplit never moves money.</p>
    </>
  );
}
