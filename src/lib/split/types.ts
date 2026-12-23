export type Member = { id: string; name: string };

export type Payer = { memberId: string; amount: number };

export type ItemLine = { id: string; name: string; amount: number; members: string[] };

/** How an expense (or a refund) is divided. All amounts are minor units of the entry's currency. */
export type Split =
  | { type: "equal"; members: string[] }
  | { type: "exact"; amounts: Record<string, number> }
  /** Hundredths of a percent: 33.33% is stored as 3333. */
  | { type: "percent"; percents: Record<string, number> }
  /** Hundredths of a share: 1.5 shares is stored as 150. */
  | { type: "shares"; shares: Record<string, number> }
  /** Receipt lines assigned to people; tax and tip follow each person's subtotal. */
  | { type: "itemized"; items: ItemLine[]; tax: number; tip: number };

export type SplitType = Split["type"];

export type EntryKind = "expense" | "income" | "transfer";

export type Entry = {
  id: string;
  kind: EntryKind;
  description: string;
  /** Minor units of `currency`, always positive. */
  amount: number;
  currency: string;
  /** 1 unit of `currency` = `rate` units of the group currency. 1 when they are the same. */
  rate: number;
  /** YYYY-MM-DD */
  date: string;
  category: string;
  /** Expense: who paid. Income: who received the money. Transfer: the sender. */
  payers: Payer[];
  /** Expense and income: who it is for. Transfer: an exact split, all to the recipient. */
  split: Split;
  note?: string;
  createdAt: number;
  updatedAt: number;
};

export type Every = "week" | "fortnight" | "month" | "year";

/** An expense that comes back: the rent, a weekly shop. Its entries are ordinary entries, see repeat.ts. */
export type Repeat = {
  id: string;
  every: Every;
  /** The day it is counted from, which sets the day of the week or of the month. */
  anchor: string;
  /** The first and the last day on which an entry may be added. */
  from: string;
  until?: string;
  entry: Omit<Entry, "id" | "date" | "createdAt" | "updatedAt">;
  createdAt: number;
  updatedAt: number;
};

/** What a group wants to spend on a category at most, in minor units of the group currency. */
export type Budget = {
  amount: number;
  per: "month" | "group";
  /** When it was set, so that two copies of a group can tell which one is the later. Older ones do not say. */
  at?: number;
};

export type Group = {
  id: string;
  name: string;
  currency: string;
  emoji: string;
  color: string;
  members: Member[];
  entries: Entry[];
  /** Ids of deleted entries, repeats, people and budgets with the time they were deleted, so a merge does not bring them back. */
  deleted: Record<string, number>;
  repeats?: Repeat[];
  /** By category. */
  budgets?: Record<string, Budget>;
  createdAt: number;
  updatedAt: number;
};

export type Balances = Record<string, number>;

export type Transfer = { from: string; to: string; amount: number };
