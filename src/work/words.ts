"use client";

import type { ReactNode } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { computeEntry } from "@/lib/split/compute";
import { formatMoney } from "@/lib/split/money";
import { countPhrase, peopleCount } from "@/lib/split/presentation";
import type { Entry, Group, SplitType } from "@/lib/split/types";
import { isStored, undo } from "@/lib/store";
import { listOf } from "@/parts/labels";

/** Says what was just done to the groups, with the way back. */
export function done(text: string, description?: ReactNode) {
  // What the browser refused to store is not saved. The warning about that stands alone.
  if (!isStored() && !text) return;
  toast.success(text, { id: "done", description, duration: 8000, action: { label: t("Undo"), onClick: () => void undo() } });
}

/** Whole sentences, because every language puts the parts together in its own way. */
const PAID: Record<SplitType, (names: { payers: string; who: string }) => string> = {
  equal: (names) => t("{payers} paid for {who}", names),
  exact: (names) => t("{payers} paid for {who}, split by amounts", names),
  percent: (names) => t("{payers} paid for {who}, split by percent", names),
  shares: (names) => t("{payers} paid for {who}, split by shares", names),
  itemized: (names) => t("{payers} paid for {who}, dish by dish", names),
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
  return PAID[entry.split.type]({ payers: from, who });
}

export const paymentsTitle = (count: number): string => (count === 1 ? t("One payment settles everything") : countPhrase(count, "{count} payment settles everything", "{count} payments settle everything"));

/** A balance as a sentence, for people who cannot see its colour. */
export function balanceLine(name: string, balance: number, currency: string): string {
  const amount = formatMoney(Math.abs(balance), currency);
  return balance > 0 ? t("{name} gets back {amount}", { name, amount }) : balance < 0 ? t("{name} owes {amount}", { name, amount }) : t("{name} is all square", { name });
}
