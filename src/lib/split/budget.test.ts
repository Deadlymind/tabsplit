import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "../../i18n";
import { budgetStates, usualPeriod, withCurrency } from "./budget";
import { chatText } from "./chat";
import { computeBalances } from "./compute";
import { pairDebts, rawDebts } from "./debts";
import { sampleGroup } from "./sample";
import { applyTransfers, settle } from "./settle";
import { computeStats } from "./stats";
import type { Entry, Group } from "./types";

afterEach(() => setDictionary("en", {}));

const spend = (id: string, date: string, amount: number, category = "food", extra: Partial<Entry> = {}): Entry => ({
  id, kind: "expense", description: id, amount, currency: "EUR", rate: 1, date, category, payers: [{ memberId: "m-maya", amount }], split: { type: "equal", members: ["m-maya", "m-theo"] }, createdAt: 0, updatedAt: 0, ...extra,
});
const flat = (entries: Entry[], patch: Partial<Group> = {}): Group => ({ ...sampleGroup(0), id: "flat", entries, ...patch });

describe("budgets", () => {
  const entries = [spend("a", "2026-11-30", 5000), spend("b", "2026-12-01", 7000), spend("c", "2026-12-31", 6000), spend("d", "2027-01-01", 9000), spend("e", "2026-12-05", 2000, "fun")];
  it("counts a month from its first to its last day", () => {
    const group = flat(entries, { budgets: { food: { amount: 12000, per: "month" }, fun: { amount: 5000, per: "group" } } });
    expect(budgetStates(group, "2026-12")).toEqual([
      { category: "food", amount: 12000, per: "month", spent: 13000, left: -1000 },
      { category: "fun", amount: 5000, per: "group", spent: 2000, left: 3000 },
    ]);
    expect(budgetStates(group, "2027-01")[0]).toMatchObject({ spent: 9000, left: 3000 });
    expect(budgetStates(group, "2027-02")[0]).toMatchObject({ spent: 0, left: 12000 });
  });
  it("agrees with the totals by category, with refunds, other currencies and repayments", () => {
    const group = { ...sampleGroup(0), budgets: { food: { amount: 20000, per: "group" as const }, lodging: { amount: 60000, per: "group" as const } } };
    const totals = new Map(computeStats(group).byCategory.map((one) => [one.category, one.total]));
    for (const state of budgetStates(group, "2026-10")) expect(state.spent).toBe(totals.get(state.category));
    // 642.00 for the apartment less the deposit of 100.00 that came back.
    expect(budgetStates(group, "2026-10")[1]).toMatchObject({ spent: 54200, left: 5800 });
  });
  it("keep their figures when the group changes its currency", () => {
    const euros: Group = { ...sampleGroup(), entries: [], repeats: [], budgets: { food: { amount: 30000, per: "month" } } };
    const yen = withCurrency(euros, "JPY");
    expect(yen.currency).toBe("JPY");
    expect(yen.budgets?.food).toEqual({ amount: 300, per: "month" });
    expect(withCurrency(yen, "KWD").budgets?.food.amount).toBe(300000);
    expect(withCurrency({ ...euros, budgets: undefined }, "JPY")).toEqual({ ...euros, budgets: undefined, currency: "JPY" });
  });
  it("takes a household by its months and a trip as a whole", () => {
    expect(usualPeriod(sampleGroup(0))).toBe("group");
    expect(usualPeriod(flat(entries))).toBe("month");
    expect(budgetStates(sampleGroup(0), "2026-10")).toEqual([]);
  });
});

describe("the knot of small debts", () => {
  it("adds up to the same balances as the group", () => {
    const group = sampleGroup(0);
    const debts = rawDebts(group);
    expect(debts.length).toBeGreaterThan(20);
    const balances = computeBalances(group);
    for (const list of [debts, pairDebts(debts), settle(balances)]) expect(Object.values(applyTransfers(balances, list)).every((balance) => balance === 0)).toBe(true);
    expect(pairDebts(debts).length).toBeLessThanOrEqual(6);
    expect(settle(balances).length).toBeLessThanOrEqual(pairDebts(debts).length);
  });
  it("sets off what two people owe each other", () => {
    expect(pairDebts([{ from: "a", to: "b", amount: 500 }, { from: "b", to: "a", amount: 800 }, { from: "c", to: "a", amount: 100 }, { from: "a", to: "c", amount: 100 }])).toEqual([{ from: "b", to: "a", amount: 300 }]);
  });
});

describe("text for the group chat", () => {
  it("names the payments the settle-up list shows", () => {
    expect(chatText(sampleGroup(0))).toBe(["Lisbon long weekend", "Spent together: €1,224.48", "", "3 payments settle everything", "Priya pays Jonas €43.44", "Theo pays Maya €153.70", "Theo pays Jonas €28.94"].join("\n"));
  });
  it("can list the balances too", () => {
    const text = chatText(sampleGroup(0), true);
    expect(text).toContain("Maya gets back €153.70");
    expect(text).toContain("Theo owes €182.64");
  });
  it("says so when nobody owes anything", () => {
    expect(chatText(flat([]))).toBe("Lisbon long weekend\nSpent together: €0.00\n\nEveryone is settled up.");
  });
  it("writes amounts and names in the chosen language", () => {
    setDictionary("de", { "{from} pays {to} {amount}": "{from} zahlt {to} {amount}" });
    expect(chatText(sampleGroup(0))).toContain("Theo zahlt Maya 153,70\u00a0€");
  });
});
