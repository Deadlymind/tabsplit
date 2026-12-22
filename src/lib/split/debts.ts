import { computeEntry } from "./compute";
import { settle } from "./settle";
import type { Group, Transfer } from "./types";

/** One small debt that one entry left behind. */
export type Debt = Transfer & { entryId: string };

/** Who owes whom after each entry, before anything is set off against anything else. */
export function rawDebts(group: Group): Debt[] {
  const order = group.members.map((member) => member.id);
  return group.entries.flatMap((entry) => settle(computeEntry(entry, group).net, order).map((debt) => ({ ...debt, entryId: entry.id })));
}

/** What is left between every two people when only their own debts to each other are set off. */
export function pairDebts(debts: readonly Transfer[]): Transfer[] {
  const pairs = new Map<string, Transfer>();
  for (const { from, to, amount } of debts) {
    const [a, b] = from < to ? [from, to] : [to, from];
    const pair = pairs.get(`${a} ${b}`) ?? { from: a, to: b, amount: 0 };
    pair.amount += from === a ? amount : -amount;
    pairs.set(`${a} ${b}`, pair);
  }
  return [...pairs.values()].filter((pair) => pair.amount !== 0).map((pair) => (pair.amount > 0 ? pair : { from: pair.to, to: pair.from, amount: -pair.amount }));
}
