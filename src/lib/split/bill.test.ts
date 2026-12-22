import { describe, expect, it } from "vitest";
import { addDish, type Bill, billInCurrency, billTotal, changeDish, giveTo, groupFromBill, readLines, removeDish, removePerson, serve, shareAmong, splitOf, toggleShare } from "./bill";
import { computeBalances, computeEntry, validateEntry } from "./compute";
import { parseGroupFile, sanitizeGroup, serializeGroup } from "./share";

const people = [
  { id: "a", name: "Ana" },
  { id: "t", name: "Tom" },
  { id: "m", name: "Mira" },
];
const bill = (patch: Partial<Bill> = {}): Bill => ({
  id: "b1",
  title: "Dinner",
  currency: "EUR",
  people,
  dishes: [
    { id: "d1", name: "Margherita", amount: 1000, members: ["a"] },
    { id: "d2", name: "Wine", amount: 2000, members: ["a", "t"] },
    { id: "d3", name: "Tiramisu", amount: 1000, members: [] },
  ],
  tax: 0,
  tip: 400,
  payerId: "a",
  ...patch,
});
const plate = (b: Bill, id: string) => serve(b).plates.find((one) => one.personId === id)!;

describe("a bill on the table", () => {
  it("adds up every plate, worked out by hand", () => {
    // 40.00 of dishes and 4.00 tip: ten per cent on everything, also on the dish nobody has claimed.
    const served = serve(bill());
    expect(served.plates.map((one) => one.total)).toEqual([2200, 1100, 0]);
    expect(served.open.map((dish) => dish.name)).toEqual(["Tiramisu"]);
    expect(served.openAmount).toBe(1100);
    expect(served.total).toBe(4400);
  });
  it("does not move the other plates when the last dish finds its people", () => {
    const done = shareAmong(bill(), "d3", ["t", "m"]);
    expect(serve(done).plates.map((one) => one.total)).toEqual([2200, 1650, 550]);
    expect(serve(done).openAmount).toBe(0);
  });
  it("shows on the plates exactly what the engine will save, for a thousand untidy bills", () => {
    let seed = 7;
    const random = (below: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    for (let round = 0; round < 1000; round += 1) {
      const everyone = Array.from({ length: 1 + random(9) }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
      const dishes = Array.from({ length: 1 + random(8) }, (_, i) => {
        const eaters = everyone.filter(() => random(3) === 0).map((one) => one.id);
        return { id: `d${i}`, name: random(5) ? `Dish ${i}` : "", amount: random(6) ? random(random(4) ? 5000 : 4) : 0, members: eaters.length ? eaters : [everyone[random(everyone.length)].id] };
      });
      const one = bill({ id: `x${round}`, people: everyone, dishes, tax: random(700), tip: random(900), payerId: "p0" });
      const served = serve(one);
      if (!dishes.some((dish) => dish.amount > 0)) continue;
      const { entries, members, currency } = groupFromBill(one, { name: "x", emoji: "x", color: "coral" }, "2026-12-22", 1);
      const { shares } = computeEntry(entries[0], { members, currency });
      for (const person of everyone) expect(plate(one, person.id).total, `round ${round}`).toBe(shares[person.id] ?? 0);
      expect(served.openAmount).toBe(0);
      expect(served.plates.reduce((sum, { total }) => sum + total, 0)).toBe(billTotal(one));
    }
  });
  it("leaves the odd cents of a dish that is still open with that dish", () => {
    const odd = bill({ dishes: [{ id: "d1", name: "Olives", amount: 100, members: ["a", "t", "m"] }, { id: "d2", name: "Bread", amount: 50, members: [] }], tip: 7 });
    const served = serve(odd);
    expect(served.plates.reduce((sum, { total }) => sum + total, 0) + served.openAmount).toBe(157);
    expect(served.openAmount).toBeGreaterThanOrEqual(52);
  });
  it("waits with tax and tip while every plate is empty", () => {
    const empty = bill({ dishes: bill().dishes.map((dish) => ({ ...dish, members: [] })) });
    expect(serve(empty).plates.every((one) => one.total === 0)).toBe(true);
    expect(serve(empty).openAmount).toBe(4400);
  });
  it("gives, shares and takes away", () => {
    expect(giveTo(bill(), "d1", "a")).toEqual(bill());
    expect(giveTo(bill(), "d1", "m").dishes[0].members).toEqual(["a", "m"]);
    expect(toggleShare(bill(), "d1", "a").dishes[0].members).toEqual([]);
    expect(changeDish(bill(), "d3", { amount: 700 }).dishes[2]).toMatchObject({ name: "Tiramisu", amount: 700 });
    expect(addDish(bill(), { name: "Espresso", amount: 250 }, "d4").dishes[3]).toEqual({ id: "d4", name: "Espresso", amount: 250, members: [] });
    expect(removeDish(bill(), "d1").dishes).toHaveLength(2);
  });
  it("takes somebody from the table together with their claims", () => {
    const left = removePerson(bill(), "a");
    expect(left.people.map((one) => one.id)).toEqual(["t", "m"]);
    expect(left.dishes.map((dish) => dish.members)).toEqual([[], ["t"], []]);
    expect(left.payerId).toBe("t");
  });
  it("keeps its figures in a currency without cents, and in one with three places", () => {
    const yen = billInCurrency(bill({ tax: 250 }), "JPY");
    expect([yen.currency, yen.dishes.map((dish) => dish.amount), yen.tax, yen.tip]).toEqual(["JPY", [10, 20, 10], 3, 4]);
    expect(billInCurrency(bill(), "KWD").dishes[0].amount).toBe(10000);
    expect(billInCurrency(bill(), "USD")).toEqual(bill({ currency: "USD" }));
  });
  it("becomes a group that can be saved and read again", () => {
    const done = shareAmong(bill(), "d3", ["t", "m"]);
    const group = groupFromBill(done, { name: "Friday", emoji: "🍕", color: "coral" }, "2026-12-22", 5);
    expect(validateEntry(group.entries[0], group)).toEqual([]);
    expect(computeBalances(group)).toEqual({ a: 2200, t: -1650, m: -550 });
    expect(sanitizeGroup(JSON.parse(JSON.stringify(group)))).toEqual(group);
    expect(splitOf({ ...done, dishes: [...done.dishes, { id: "d9", name: " ", amount: 0, members: [] }] }).items).toHaveLength(3);
  });
  it("can be read again however long it is", () => {
    const everyone = people.map(({ id }) => id);
    const dishes = Array.from({ length: 300 }, (_, i) => ({ id: `d${i}`, name: `Dish ${i}`, amount: 100 + i, members: everyone }));
    const group = groupFromBill(bill({ dishes }), { name: "Banquet", emoji: "🍕", color: "coral" }, "2026-12-22", 5);
    expect(sanitizeGroup(JSON.parse(JSON.stringify(group)), 0, true)).toEqual(group);
    expect(parseGroupFile(serializeGroup(group))).toEqual(group);
  });
});

describe("the text of a receipt", () => {
  it("becomes one dish a line", () => {
    expect(readLines("Margherita  11.50\n2x Beer ..... 9.00 €\n\nThank you!\nWater €3\nSubtotal 23.50\nTotal: 23.50", 2)).toEqual([
      { name: "Margherita", amount: 1150 },
      { name: "2x Beer", amount: 900 },
      { name: "Water", amount: 300 },
    ]);
  });
  it("keeps numbers that belong to the name", () => {
    expect(readLines("7up 2.50\nPizza no. 4 12.00", 2)).toEqual([
      { name: "7up", amount: 250 },
      { name: "Pizza no. 4", amount: 1200 },
    ]);
    expect(readLines("Ramen 1,250", 0)).toEqual([{ name: "Ramen", amount: 1250 }]);
  });
});
