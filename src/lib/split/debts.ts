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
