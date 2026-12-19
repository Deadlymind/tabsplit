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

export type Group = {
  id: string;
  name: string;
  currency: string;
  emoji: string;
  color: string;
  members: Member[];
  entries: Entry[];
  /** Ids of deleted entries with the time they were deleted, so a merge does not bring them back. */
  deleted: Record<string, number>;
  createdAt: number;
  updatedAt: number;
};

export type Balances = Record<string, number>;

export type Transfer = { from: string; to: string; amount: number };
