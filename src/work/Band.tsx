"use client";

import { ArrowLeft, Redo2, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { t } from "@/i18n";
import { totalOutstanding } from "@/lib/split/compute";
import { formatMoney, signedMoney } from "@/lib/split/money";
import type { Balances, Group } from "@/lib/split/types";
import { useTimeline } from "@/lib/store";
import { Go } from "@/parts/Go";
import { lettersOf } from "@/parts/labels";
import { useLocale } from "@/use-locale";
import { redoOne, undoOne } from "./steps";
import { balanceLine } from "./words";

type BarProps = {
  /** With its texts in the language of the page, as everywhere in here. */
  group: Group;
  /** Whether there is a list of groups to go back to. */
  back: boolean;
  /** The button that takes the group out of the app. */
  share: ReactNode;
};

/** Stays at the top of the window: which group it is, one step back or forth, and the way out. */
export function GroupBar({ group, back, share }: BarProps) {
  useLocale();
  const line = useTimeline();
  return (
    <div className="group-bar">
      <div className="wrap">
        {back && (
          <Go to={{}} className="group-back">
            <ArrowLeft size={20} strokeWidth={2.4} aria-hidden="true" />
            <span>All groups</span>
          </Go>
        )}
        <h1 title={group.name} data-user-content="">
          <span aria-hidden="true">{group.emoji}</span> <bdi>{group.name}</bdi>
        </h1>
        <div className="group-tools">
          <button type="button" className="icon-button" aria-label={t("Undo")} title={line.undo ? t("Undo: {what}", { what: line.undo() }) : t("Undo")} disabled={!line.undo} onClick={undoOne}>
            <Undo2 size={21} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={t("Redo")} title={line.redo ? t("Redo: {what}", { what: line.redo() }) : t("Redo")} disabled={!line.redo} onClick={redoOne}>
            <Redo2 size={21} strokeWidth={2.2} aria-hidden="true" />
          </button>
          {share}
        </div>
      </div>
    </div>
  );
}

/** A plate that shows how far somebody is from being square: its rim fills up in olive or in red. */
function BalancePlate({ name, balance, most, currency, onPress }: { name: string; balance: number; most: number; currency: string; onPress: () => void }) {
  const part = balance ? Math.max(4, (Math.abs(balance) / most) * 100) : 0;
  const sum = signedMoney(balance, currency, { short: true });
  return (
    <li>
      <button type="button" className="balance-plate lit" title={name} data-owed={balance > 0 || undefined} data-owes={balance < 0 || undefined} onClick={onPress}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r="45.5" pathLength={100} fill="none" strokeWidth="6" style={{ strokeDasharray: `${part} ${100 - part}` }} />
        </svg>
        <span className="small-name" data-user-content="" aria-hidden="true" dir="auto">
          {name}
        </span>
        <b className="sum fit" aria-hidden="true" style={lettersOf(sum)}>
          {sum}
        </b>
        <span className="visually-hidden" translate="no">
          {balanceLine(name, balance, currency)}
        </span>
      </button>
    </li>
  );
}

/** The table of the group: a plate for everyone with their balance, and the bill between them. */
export function Band({ group, balances, spent, onPerson }: { group: Group; balances: Balances; spent: number; onPerson: (id: string) => void }) {
  useLocale();
  const open = totalOutstanding(balances);
  const most = Math.max(1, ...Object.values(balances).map(Math.abs));
  const money = (amount: number) => formatMoney(amount, group.currency);
  return (
    <div className="cloth band" data-many={group.members.length > 6 || undefined} data-crowd={group.members.length > 8 || undefined}>
      <div className="wrap">
        <ul className="band-plates" aria-label={t("Balances")}>
          {group.members.map((member) => (
            <BalancePlate key={member.id} name={member.name} balance={balances[member.id] ?? 0} most={most} currency={group.currency} onPress={() => onPerson(member.id)} />
          ))}
        </ul>
        <p className="slip lit band-slip" translate="no">
          <span>{t("{amount} spent", { amount: money(spent) })}</span>
          <b>{open ? t("{amount} to settle", { amount: money(open) }) : t("settled up")}</b>
        </p>
      </div>
    </div>
  );
}
