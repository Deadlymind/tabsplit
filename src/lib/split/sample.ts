import type { Entry, Group, Split } from "./types";

export const SAMPLE_GROUP_ID = "sample-lisbon";

const MAYA = "m-maya";
const JONAS = "m-jonas";
const PRIYA = "m-priya";
const THEO = "m-theo";
const ALL = [MAYA, JONAS, PRIYA, THEO];

/**
 * A made-up trip that uses every kind of entry and split, so each screen has something to show.
 * The people and the figures are fictional.
 */
export function sampleGroup(now: number = Date.now()): Group {
  let n = 0;
  const entry = (
    date: string,
    description: string,
    category: string,
    amount: number,
    payers: [string, number][],
    split: Split,
    extra: Partial<Entry> = {},
  ): Entry => {
    n += 1;
    const createdAt = now - (20 - n) * 60_000;
    return {
      id: `s-${n}`,
      kind: "expense",
      description,
      amount,
      currency: "EUR",
      rate: 1,
      date,
      category,
      payers: payers.map(([memberId, paid]) => ({ memberId, amount: paid })),
      split,
      createdAt,
      updatedAt: createdAt,
      ...extra,
    };
  };

  const entries: Entry[] = [
    entry("2026-10-08", "Apartment in Alfama, 3 nights", "lodging", 64200, [[MAYA, 64200]], { type: "equal", members: ALL }),
    entry("2026-10-08", "Snacks at the airport", "food", 2840, [[PRIYA, 2840]], { type: "equal", members: ALL }, {
      currency: "GBP",
      rate: 1.17,
      note: "Paid in pounds before the flight.",
    }),
    entry("2026-10-09", "Taxi from the airport", "transport", 3850, [[JONAS, 3850]], { type: "equal", members: ALL }),
    entry(
      "2026-10-09",
      "Groceries for the flat",
      "groceries",
      8637,
      [[PRIYA, 8637]],
      { type: "shares", shares: { [MAYA]: 100, [JONAS]: 100, [PRIYA]: 100, [THEO]: 200 } },
      { note: "Theo's sister joined for breakfasts, so he takes two shares." },
    ),
    entry("2026-10-09", "Seafood dinner", "food", 13348, [[THEO, 13348]], {
      type: "itemized",
      items: [
        { id: "i-1", name: "Grilled octopus", amount: 2400, members: [MAYA, JONAS] },
        { id: "i-2", name: "Clams in garlic", amount: 1850, members: [PRIYA] },
        { id: "i-3", name: "Sea bass", amount: 2700, members: [THEO] },
        { id: "i-4", name: "Bread and olives", amount: 600, members: ALL },
        { id: "i-5", name: "Vinho verde", amount: 3200, members: [MAYA, JONAS, THEO] },
      ],
      tax: 1398,
      tip: 1200,
    }),
    entry(
      "2026-10-10",
      "Fado night tickets",
      "fun",
      12000,
      [
        [MAYA, 7000],
        [JONAS, 5000],
      ],
      { type: "equal", members: ALL },
    ),
    entry(
      "2026-10-10",
      "Surf lesson",
      "fun",
      15000,
      [[PRIYA, 15000]],
      { type: "exact", amounts: { [MAYA]: 4500, [PRIYA]: 4500, [THEO]: 6000 } },
      { note: "Theo also rented a board." },
    ),
    entry("2026-10-11", "Hire car to Sintra", "transport", 9700, [[JONAS, 9700]], {
      type: "percent",
      percents: { [JONAS]: 4000, [MAYA]: 3000, [PRIYA]: 3000 },
    }),
    entry("2026-10-11", "Pastéis de nata", "food", 1400, [[THEO, 1400]], { type: "equal", members: ALL }),
    entry("2026-10-11", "Pharmacy", "health", 990, [[JONAS, 990]], { type: "equal", members: [PRIYA] }),
    entry("2026-10-12", "Apartment deposit returned", "lodging", 10000, [[MAYA, 10000]], { type: "equal", members: ALL }, { kind: "income" }),
    entry("2026-10-14", "Jonas paid Maya back", "other", 15000, [[JONAS, 15000]], { type: "exact", amounts: { [MAYA]: 15000 } }, { kind: "transfer" }),
  ];

  return {
    id: SAMPLE_GROUP_ID,
    name: "Lisbon long weekend",
    currency: "EUR",
    emoji: "🏖️",
    // The red cloth of the house: it is the first table a visitor sees.
    color: "coral",
    members: [
      { id: MAYA, name: "Maya" },
      { id: JONAS, name: "Jonas" },
      { id: PRIYA, name: "Priya" },
      { id: THEO, name: "Theo" },
    ],
    entries,
    deleted: {},
    createdAt: now - 21 * 60_000,
    updatedAt: now,
  };
}
