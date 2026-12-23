import { newId } from "./ids";
import { allocate, sameFigures, seedFromId } from "./money";
import type { Receipt } from "./receipt";
import type { Entry, Group, ItemLine, Member, Split } from "./types";

/**
 * A restaurant bill on the table: dishes that lie on plates. It is the itemised split of an entry, plus the people
 * around it, so that a bill can be laid out before any of it is saved.
 */
export type Bill = {
  id: string;
  title: string;
  currency: string;
  people: Member[];
  dishes: ItemLine[];
  tax: number;
  tip: number;
  payerId: string;
};

export type Portion = { dishId: string; index: number; amount: number };
export type Plate = {
  personId: string;
  portions: Portion[];
  /** Their part of tax and tip. */
  extra: number;
  total: number;
};
export type Served = {
  plates: Plate[];
  /** Dishes nobody has claimed yet. */
  open: ItemLine[];
  /** What those cost, with their part of tax and tip. */
  openAmount: number;
  total: number;
};

/** An empty line at the end of the slip is not a dish. */
const isWritten = (dish: ItemLine) => dish.amount > 0 || dish.name.trim() !== "";

export const billTotal = (bill: Pick<Bill, "dishes" | "tax" | "tip">): number => bill.dishes.reduce((sum, dish) => sum + dish.amount, 0) + bill.tax + bill.tip;

/**
 * What lies on every plate. The parts are worked out exactly as in splitShares, so once every dish has found its
 * people the plates show what will be saved. Until then the dishes that are left keep their part of tax and tip.
 */
export function serve(bill: Bill): Served {
  const seed = seedFromId(bill.id);
  const order = bill.people.map((person) => person.id);
  const plates = new Map<string, Plate>(order.map((id) => [id, { personId: id, portions: [], extra: 0, total: 0 }]));
  // The place among the dishes that are saved decides who gets an odd cent.
  bill.dishes.filter(isWritten).forEach((dish, place) => {
    const eaters = order.filter((id) => dish.members.includes(id));
    if (dish.amount === 0) return;
    const parts = allocate(dish.amount, eaters.map(() => 1), seed + place);
    eaters.forEach((id, i) => plates.get(id)?.portions.push({ dishId: dish.id, index: bill.dishes.indexOf(dish), amount: parts[i] }));
  });
  const open = bill.dishes.filter((dish) => dish.amount > 0 && !dish.members.some((id) => order.includes(id)));
  const openBase = open.reduce((sum, dish) => sum + dish.amount, 0);
  const eating = [...plates.values()].filter((plate) => plate.portions.length > 0);
  const weights = eating.map((plate) => plate.portions.reduce((sum, portion) => sum + portion.amount, 0));
  // With nothing on any plate, tax and tip wait with the dishes.
  const extras = eating.length ? allocate(bill.tax + bill.tip, openBase > 0 ? [...weights, openBase] : weights, seed) : [];
  eating.forEach((plate, i) => {
    plate.extra = extras[i];
    plate.total = weights[i] + extras[i];
  });
  const total = billTotal(bill);
  return { plates: [...plates.values()], open, openAmount: total - eating.reduce((sum, plate) => sum + plate.total, 0), total };
}

/** The parts of a bill as the engine knows them, for an entry. */
export const splitOf = (bill: Pick<Bill, "dishes" | "tax" | "tip">): Extract<Split, { type: "itemized" }> => ({
  type: "itemized",
  items: bill.dishes.filter(isWritten).map((dish) => ({ ...dish, name: dish.name.trim(), members: [...dish.members] })),
  tax: bill.tax,
  tip: bill.tip,
});

const withDish = <T extends Pick<Bill, "dishes">>(bill: T, id: string, change: (dish: ItemLine) => ItemLine): T => ({ ...bill, dishes: bill.dishes.map((dish) => (dish.id === id ? change(dish) : dish)) });

/** Puts a dish in front of somebody, next to those who share it already. */
export const giveTo = <T extends Pick<Bill, "dishes">>(bill: T, dishId: string, personId: string): T =>
  withDish(bill, dishId, (dish) => (dish.members.includes(personId) ? dish : { ...dish, members: [...dish.members, personId] }));

export const toggleShare = <T extends Pick<Bill, "dishes">>(bill: T, dishId: string, personId: string): T =>
  withDish(bill, dishId, (dish) => ({ ...dish, members: dish.members.includes(personId) ? dish.members.filter((id) => id !== personId) : [...dish.members, personId] }));

export const shareAmong = <T extends Pick<Bill, "dishes">>(bill: T, dishId: string, people: readonly string[]): T => withDish(bill, dishId, (dish) => ({ ...dish, members: [...people] }));

export const changeDish = <T extends Pick<Bill, "dishes">>(bill: T, dishId: string, patch: Partial<Pick<ItemLine, "name" | "amount">>): T => withDish(bill, dishId, (dish) => ({ ...dish, ...patch }));

export const addDish = <T extends Pick<Bill, "dishes">>(bill: T, dish: Pick<ItemLine, "name" | "amount">, id = newId()): T => ({ ...bill, dishes: [...bill.dishes, { ...dish, id, members: [] }] });

/** Puts what stands on a receipt to what is on the table already. */
export const addReceipt = <T extends Pick<Bill, "dishes" | "tax" | "tip">>(bill: T, { dishes, tax, tip }: Pick<Receipt, "dishes" | "tax" | "tip">): T => ({
  ...dishes.reduce((next, dish) => addDish(next, dish), bill),
  tax: bill.tax + tax,
  tip: bill.tip + tip,
});

/** The same bill in another currency: what was typed stays, whether that one has cents or not. */
export function billInCurrency(bill: Bill, currency: string): Bill {
  const move = (value: number) => sameFigures(value, bill.currency, currency);
  return { ...bill, currency, tax: move(bill.tax), tip: move(bill.tip), dishes: bill.dishes.map((dish) => ({ ...dish, amount: move(dish.amount) })) };
}

export const removeDish = <T extends Pick<Bill, "dishes">>(bill: T, dishId: string): T => ({ ...bill, dishes: bill.dishes.filter((dish) => dish.id !== dishId) });

export function removePerson(bill: Bill, personId: string): Bill {
  const people = bill.people.filter((person) => person.id !== personId);
  return {
    ...bill,
    people,
    dishes: bill.dishes.map((dish) => ({ ...dish, members: dish.members.filter((id) => id !== personId) })),
    payerId: bill.payerId === personId ? (people[0]?.id ?? "") : bill.payerId,
  };
}

/** The whole bill as the first entry of a new group. */
export function groupFromBill(bill: Bill, details: Pick<Group, "name" | "emoji" | "color">, day: string, now: number = Date.now()): Group {
  const split = splitOf(bill);
  const amount = billTotal(bill);
  const entry: Entry = {
    id: bill.id,
    kind: "expense",
    description: bill.title,
    amount,
    currency: bill.currency,
    rate: 1,
    date: day,
    category: "food",
    payers: [{ memberId: bill.payerId, amount }],
    split,
    createdAt: now,
    updatedAt: now,
  };
  return { id: newId(), ...details, currency: bill.currency, members: bill.people.map((person) => ({ ...person })), entries: [entry], deleted: {}, createdAt: now, updatedAt: now };
}
