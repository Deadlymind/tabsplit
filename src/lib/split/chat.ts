import { plural, t } from "../../i18n";
import { computeBalances } from "./compute";
import { formatMoney } from "./money";
import { groupName } from "./presentation";
import { settle } from "./settle";
import { computeStats } from "./stats";
import type { Group } from "./types";

/** The settlement in plain words, for a group chat. Without markup, because every chat has its own. */
export function chatText(group: Group, withBalances = false): string {
  const names = new Map(group.members.map((member) => [member.id, member.name]));
  const name = (id: string) => names.get(id) ?? t("Someone");
  const money = (amount: number) => formatMoney(amount, group.currency);
  const balances = computeBalances(group);
  const payments = settle(balances, group.members.map((member) => member.id));
  const { total } = computeStats(group);
  const lines = [groupName(group), t("Spent together: {amount}", { amount: money(total) })];
  if (withBalances) {
    lines.push("");
    for (const member of group.members) {
      const balance = balances[member.id] ?? 0;
      const values = { name: member.name, amount: money(Math.abs(balance)) };
      lines.push(balance > 0 ? t("{name} gets back {amount}", values) : balance < 0 ? t("{name} owes {amount}", values) : t("{name} is all square", values));
    }
  }
  lines.push("");
  if (!payments.length) lines.push(t("Everyone is settled up."));
  else {
    lines.push(plural(payments.length, "{count} payment settles everything", "{count} payments settle everything"));
    for (const { from, to, amount } of payments.slice(1)) lines.push(t("{from} pays {to} {amount}", { from: name(from), to: name(to), amount: money(amount) }));
  }
  return lines.join("\n");
}
