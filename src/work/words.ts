"use client";

import type { ReactNode } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { computeEntry } from "@/lib/split/compute";
import { formatMoney, shortMoney } from "@/lib/split/money";
import { countPhrase, peopleCount } from "@/lib/split/presentation";
import type { Entry, Group, SplitType } from "@/lib/split/types";
import { undo } from "@/lib/store";
import { listOf } from "@/parts/labels";

/** Says what was just done to the groups, with the way back. */
export function done(text: string, description?: ReactNode) {
  toast.success(text, { id: "done", description, duration: 8000, action: { label: t("Undo"), onClick: () => void undo() } });
}

const SPLIT: Record<SplitType, () => string> = {
  equal: () => t("split equally"),
  exact: () => t("split by amounts"),
  percent: () => t("split by percent"),
  shares: () => t("split by shares"),
  itemized: () => t("itemised"),
};

export const nameIn = (group: Pick<Group, "members">) => {
  const names = new Map(group.members.map((member) => [member.id, member.name]));
  return (id: string): string => names.get(id) ?? t("Someone");
};

/** Who paid and who it was for, in one sentence. */
export function entryLine(entry: Entry, group: Group): string {
  const name = nameIn(group);
  const { paid, shares } = computeEntry(entry, group);
  const from = listOf(Object.keys(paid).map(name));
  const takers = Object.keys(shares);
  if (entry.kind === "transfer") return t("{from} paid {to}", { from, to: listOf(takers.map(name)) });
  const who = takers.length === group.members.length && takers.length > 1 ? t("everyone") : takers.length > 3 ? peopleCount(takers.length) : listOf(takers.map(name));
  if (entry.kind === "income") return t("{payers} received it for {who}", { payers: from, who });
  return entry.split.type === "equal" ? t("{payers} paid for {who}", { payers: from, who }) : t("{payers} paid for {who}, {split}", { payers: from, who, split: SPLIT[entry.split.type]() });
}

export const paymentsTitle = (count: number): string => (count === 1 ? t("One payment settles everything") : countPhrase(count, "{count} payment settles everything", "{count} payments settle everything"));

const withSign = (amount: number, text: string) => `${amount > 0 ? "+" : amount < 0 ? "−" : ""}${text}`;
/** With the sign that says whether somebody gets money or owes it. */
export const signed = (amount: number, currency: string): string => withSign(amount, formatMoney(Math.abs(amount), currency));
/** The same for a small plate. */
export const signedShort = (amount: number, currency: string): string => withSign(amount, shortMoney(Math.abs(amount), currency));

/** A balance as a sentence, for people who cannot see its colour. */
export function balanceLine(name: string, balance: number, currency: string): string {
  const amount = formatMoney(Math.abs(balance), currency);
  return balance > 0 ? t("{name} gets back {amount}", { name, amount }) : balance < 0 ? t("{name} owes {amount}", { name, amount }) : t("{name} is all square", { name });
}
