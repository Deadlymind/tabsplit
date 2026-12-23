import { describe, expect, it } from "vitest";
import { computeBalances, computeEntry, fixRemainder, itemizedTotal, memberBreakdown, splitShares, validateEntry } from "./compute";
import { allocate, convertMinor, formatMoney, parseAmount, seedFromId, toDecimalString } from "./money";
import { quickSplit } from "./quick";
import { sampleGroup } from "./sample";
import { applyTransfers, settle } from "./settle";
import { computeStats, filterEntries } from "./stats";
import type { Entry, Group, Split } from "./types";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const total = (o: Record<string, number>) => sum(Object.values(o));

const members = [
  { id: "a", name: "Ana" },
  { id: "b", name: "Ben" },
  { id: "c", name: "Cleo" },
];
const ORDER = ["a", "b", "c"];

function entry(amount: number, payers: [string, number][], split: Split, extra: Partial<Entry> = {}): Entry {
  return {
    id: "e1",
    kind: "expense",
    description: "Test",
    amount,
    currency: "USD",
    rate: 1,
    date: "2026-01-01",
    category: "food",
    payers: payers.map(([memberId, a]) => ({ memberId, amount: a })),
    split,
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  };
}

function group(entries: Entry[], extra: Partial<Group> = {}): Group {
  return { id: "g", name: "G", currency: "USD", emoji: "x", color: "lime", members, entries, deleted: {}, createdAt: 0, updatedAt: 0, ...extra };
}

describe("parseAmount and formatting", () => {
  it("reads dots and commas", () => {
    expect(parseAmount("12.50", 2)).toBe(1250);
    expect(parseAmount("12,5", 2)).toBe(1250);
    expect(parseAmount("1,234.56", 2)).toBe(123456);
    expect(parseAmount("1.234,56", 2)).toBe(123456);
    expect(parseAmount("1,234", 2)).toBe(123400);
    expect(parseAmount("€ 40", 2)).toBe(4000);
    expect(parseAmount(".5", 2)).toBe(50);
    expect(parseAmount("1500", 0)).toBe(1500);
    expect(parseAmount("0,125", 3)).toBe(125);
    // The language of the page decides what a single sign with three digits behind it means.
    expect(parseAmount("1.234", 2, ",")).toBe(123400);
    expect(parseAmount("1.234", 2, ".")).toBe(123);
    expect(parseAmount("1,234", 3, ".")).toBe(1234000);
    expect(parseAmount("1,234", 3, ",")).toBe(1234);
    // What a field writes itself is read the same way in every language.
    expect(parseAmount(toDecimalString(1234, 3), 3, ",")).toBe(1234);
    expect(parseAmount(toDecimalString(123456, 2), 2, ",")).toBe(123456);
  });
  it("rounds extra decimals half up", () => {
    expect(parseAmount("1.005", 2)).toBe(101);
    expect(parseAmount("1.004", 2)).toBe(100);
    expect(parseAmount("2.5", 0)).toBe(3);
  });
  it("rejects what is not an amount", () => {
    expect(parseAmount("", 2)).toBeNull();
    expect(parseAmount("abc", 2)).toBeNull();
    expect(parseAmount("-5", 2)).toBeNull();
  });
  it("prints minor units", () => {
    expect(toDecimalString(1250, 2)).toBe("12.50");
    expect(toDecimalString(-5, 2)).toBe("-0.05");
    expect(toDecimalString(1500, 0)).toBe("1500");
    expect(toDecimalString(1234, 3)).toBe("1.234");
    expect(formatMoney(1250, "USD", "en-US")).toBe("$12.50");
    expect(formatMoney(1500, "JPY", "en-US")).toBe("¥1,500");
  });
});

describe("allocate: the remainder rule", () => {
  it("always adds up to the total", () => {
    for (const t of [0, 1, 2, 99, 100, 101, 1000, 9999, 123457]) {
      for (const w of [[1, 1, 1], [1, 2, 3], [5, 0, 7, 11], [1], [3, 3, 3, 3, 3, 3, 3]]) {
        for (const r of [0, 1, 5]) expect(sum(allocate(t, w, r))).toBe(t);
      }
    }
  });
  it("rounds down, then hands leftover cents to the largest fractions", () => {
    // 100 over weights 1:1:4 → exact 16.67, 16.67, 66.67: every fraction is the same, so the first two get the cents.
    expect(allocate(100, [1, 1, 4])).toEqual([17, 17, 66]);
    // 10 over 1:2 → 3.33 and 6.67: the larger fraction (.67) gets the cent.
    expect(allocate(10, [1, 2])).toEqual([3, 7]);
    // 100 over 1:2:4 → 14.29, 28.57, 57.14: the cent goes to .57.
    expect(allocate(100, [1, 2, 4])).toEqual([14, 29, 57]);
  });
  it("breaks ties by rotating the starting person", () => {
    expect(allocate(100, [1, 1, 1], 0)).toEqual([34, 33, 33]);
    expect(allocate(100, [1, 1, 1], 1)).toEqual([33, 34, 33]);
    expect(allocate(100, [1, 1, 1], 2)).toEqual([33, 33, 34]);
    expect(allocate(100, [1, 1, 1], 3)).toEqual([34, 33, 33]);
    expect(allocate(101, [1, 1, 1], 2)).toEqual([34, 33, 34]);
  });
  it("never differs by more than one cent between equal weights", () => {
    const parts = allocate(1000, [1, 1, 1, 1, 1, 1, 1], 4);
    expect(Math.max(...parts) - Math.min(...parts)).toBe(1);
  });
  it("gives nothing to a zero weight and splits equally when all are zero", () => {
    expect(allocate(100, [1, 0, 1])).toEqual([50, 0, 50]);
    expect(allocate(90, [0, 0, 0])).toEqual([30, 30, 30]);
    expect(allocate(50, [])).toEqual([]);
  });
  it("is exact when the weights are the amounts themselves", () => {
    expect(allocate(600, [100, 200, 300])).toEqual([100, 200, 300]);
  });
  it("handles negative totals and very large numbers", () => {
    expect(allocate(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    const big = allocate(9_000_000_000_001, [1_000_000, 2_000_000, 3_000_000]);
    expect(sum(big)).toBe(9_000_000_000_001);
  });
  it("derives a stable rotation from an id", () => {
    expect(seedFromId("abc")).toBe(seedFromId("abc"));
    expect(Number.isInteger(seedFromId("abc"))).toBe(true);
  });
});

describe("split types", () => {
  it("equal", () => {
    const s = splitShares({ type: "equal", members: ["a", "b", "c"] }, 1000, ORDER, 0);
    expect(s).toEqual({ a: 334, b: 333, c: 333 });
    expect(splitShares({ type: "equal", members: ["c", "a"] }, 999, ORDER, 0)).toEqual({ a: 500, c: 499 });
  });
  it("equal split does not depend on the order people were ticked", () => {
    const one = splitShares({ type: "equal", members: ["a", "b", "c"] }, 1000, ORDER, 7);
    const two = splitShares({ type: "equal", members: ["c", "b", "a"] }, 1000, ORDER, 7);
    expect(one).toEqual(two);
  });
  it("exact amounts", () => {
    expect(splitShares({ type: "exact", amounts: { a: 250, b: 750 } }, 1000, ORDER, 0)).toEqual({ a: 250, b: 750 });
  });
  it("percentages", () => {
    const s = splitShares({ type: "percent", percents: { a: 5000, b: 2500, c: 2500 } }, 1001, ORDER, 0);
    expect(total(s)).toBe(1001);
    expect(s).toEqual({ a: 501, b: 250, c: 250 });
    const thirds = splitShares({ type: "percent", percents: { a: 3334, b: 3333, c: 3333 } }, 100, ORDER, 0);
    expect(total(thirds)).toBe(100);
  });
  it("shares and weights", () => {
    const s = splitShares({ type: "shares", shares: { a: 100, b: 100, c: 200 } }, 1000, ORDER, 0);
    expect(s).toEqual({ a: 250, b: 250, c: 500 });
    const half = splitShares({ type: "shares", shares: { a: 150, b: 100 } }, 1001, ORDER, 0);
    expect(total(half)).toBe(1001);
    expect(half.a).toBeGreaterThan(half.b);
  });
  it("itemised lines with tax and tip spread in proportion", () => {
    const split: Split = {
      type: "itemized",
      items: [
        { id: "1", name: "Pizza", amount: 2000, members: ["a", "b"] },
        { id: "2", name: "Salad", amount: 1300, members: ["c"] },
        { id: "3", name: "Water", amount: 300, members: ["a", "b", "c"] },
      ],
      tax: 360,
      tip: 720,
    };
    const amount = itemizedTotal(split);
    expect(amount).toBe(4680);
    const s = splitShares(split, amount, ORDER, 0);
    // Subtotals: a 1100, b 1100, c 1400 of 3600 → tax and tip of 1080 split 330 / 330 / 420.
    expect(s).toEqual({ a: 1430, b: 1430, c: 1820 });
  });
  it("itemised split reconciles when lines do not divide evenly", () => {
    const split: Split = {
      type: "itemized",
      items: [
        { id: "1", name: "Sharing plate", amount: 1001, members: ["a", "b", "c"] },
        { id: "2", name: "Steak", amount: 2599, members: ["b"] },
      ],
      tax: 287,
      tip: 541,
    };
    const amount = itemizedTotal(split);
    const s = splitShares(split, amount, ORDER, 3);
    expect(total(s)).toBe(amount);
    expect(s.b).toBeGreaterThan(s.a);
    // a and c share one line: at most a cent apart on the line, and a cent on the tax and tip that follow it.
    expect(Math.abs(s.a - s.c)).toBeLessThanOrEqual(2);
  });
  it("uses stored figures as proportions when they do not add up", () => {
    const s = splitShares({ type: "exact", amounts: { a: 100, b: 100 } }, 301, ORDER, 0);
    expect(total(s)).toBe(301);
  });
});

describe("computeEntry", () => {
  it("one payer, equal split", () => {
    const e = entry(3000, [["a", 3000]], { type: "equal", members: ["a", "b", "c"] });
    const r = computeEntry(e, group([e]));
    expect(r.net).toEqual({ a: 2000, b: -1000, c: -1000 });
    expect(total(r.net)).toBe(0);
  });
  it("several payers", () => {
    const e = entry(
      10000,
      [
        ["a", 7000],
        ["b", 3000],
      ],
      { type: "equal", members: ["a", "b", "c"] },
    );
    const r = computeEntry(e, group([e]));
    expect(r.paidGroup).toEqual({ a: 7000, b: 3000 });
    expect(total(r.sharesGroup)).toBe(10000);
    expect(total(r.net)).toBe(0);
    expect(r.net.c).toBeLessThan(0);
    expect(r.net.a).toBe(7000 - r.sharesGroup.a);
  });
  it("income is the mirror image of an expense", () => {
    const e = entry(900, [["a", 900]], { type: "equal", members: ["a", "b", "c"] }, { kind: "income" });
    const r = computeEntry(e, group([e]));
    expect(r.net).toEqual({ a: -600, b: 300, c: 300 });
  });
  it("a transfer moves the balance between two people", () => {
    const e = entry(500, [["b", 500]], { type: "exact", amounts: { a: 500 } }, { kind: "transfer" });
    const r = computeEntry(e, group([e]));
    expect(r.net).toEqual({ b: 500, a: -500 });
  });
  it("converts another currency at the given rate and still reconciles", () => {
    const e = entry(
      10000,
      [
        ["a", 6000],
        ["b", 4000],
      ],
      { type: "equal", members: ["a", "b", "c"] },
      { currency: "EUR", rate: 1.0837 },
    );
    const r = computeEntry(e, group([e]));
    expect(r.totalGroup).toBe(10837);
    expect(total(r.sharesGroup)).toBe(10837);
    expect(total(r.paidGroup)).toBe(10837);
    expect(total(r.net)).toBe(0);
    expect(total(r.shares)).toBe(10000);
  });
  it("converts between currencies with different minor units", () => {
    expect(convertMinor(15000, 0.0062, 0, 2)).toBe(9300); // ¥15,000 at 0.0062 → $93.00
    expect(convertMinor(1000, 3.25, 3, 2)).toBe(325); // 1.000 KWD at 3.25 → $3.25
    expect(convertMinor(999, 1.005, 2, 2)).toBe(1004); // 9.99 × 1.005 = 10.03995 → 10.04
    const e = entry(15000, [["a", 15000]], { type: "equal", members: ["a", "b", "c"] }, { currency: "JPY", rate: 0.0062 });
    const r = computeEntry(e, group([e]));
    expect(r.totalGroup).toBe(9300);
    expect(total(r.net)).toBe(0);
  });
  it("leaves balances alone when nobody is charged", () => {
    const e = entry(1000, [["a", 1000]], { type: "equal", members: [] });
    expect(computeEntry(e, group([e])).net).toEqual({ a: 0 });
  });
});

describe("validation and the one-tap remainder fix", () => {
  const g = group([]);
  it("accepts a correct entry", () => {
    expect(validateEntry(entry(1000, [["a", 1000]], { type: "exact", amounts: { a: 400, b: 600 } }), g)).toEqual([]);
  });
  it("reports what is left to assign", () => {
    const issues = validateEntry(entry(1000, [["a", 1000]], { type: "exact", amounts: { a: 400, b: 500 } }), g);
    expect(issues.map((i) => [i.code, i.diff])).toEqual([["split-sum", 100]]);
    const pct = validateEntry(entry(1000, [["a", 1000]], { type: "percent", percents: { a: 6000, b: 5000 } }), g);
    expect(pct.map((i) => [i.code, i.diff])).toEqual([["percent-sum", -1000]]);
    const pay = validateEntry(
      entry(
        1000,
        [
          ["a", 300],
          ["b", 300],
        ],
        { type: "equal", members: ["a"] },
      ),
      g,
    );
    expect(pay.map((i) => [i.code, i.diff])).toEqual([["payers-sum", 400]]);
  });
  it("flags missing payers, participants, unassigned lines and unknown people", () => {
    const codes = (e: Entry) => validateEntry(e, g).map((i) => i.code);
    expect(codes(entry(0, [], { type: "equal", members: [] }))).toEqual(["amount", "no-payer", "no-participants"]);
    expect(codes(entry(500, [["a", 500]], { type: "itemized", items: [{ id: "1", name: "x", amount: 500, members: [] }], tax: 0, tip: 0 }))).toEqual([
      "items-unassigned",
    ]);
    expect(codes(entry(600, [["a", 600]], { type: "itemized", items: [{ id: "1", name: "x", amount: 500, members: ["a"] }], tax: 0, tip: 0 }))).toEqual([
      "items-sum",
    ]);
    expect(codes(entry(500, [["z", 500]], { type: "equal", members: ["a"] }))).toEqual(["unknown-member"]);
    expect(codes(entry(500, [["a", 500]], { type: "exact", amounts: { a: 500 } }, { kind: "transfer" }))).toEqual(["transfer-same"]);
    expect(codes(entry(500, [["a", 500]], { type: "equal", members: ["a"] }, { currency: "EUR", rate: 0 }))).toEqual(["rate"]);
  });
  it("gives the remainder to the people who have nothing yet", () => {
    const fix = fixRemainder({ a: 400 }, ORDER, 1001, 0)!;
    expect(fix.how).toBe("blank");
    expect(fix.targets).toEqual(["b", "c"]);
    expect(fix.values).toEqual({ a: 400, b: 301, c: 300 });
    expect(total(fix.values)).toBe(1001);
  });
  it("spreads a remainder across everyone when nobody is blank", () => {
    const fix = fixRemainder({ a: 300, b: 300, c: 300 }, ORDER, 1000, 1)!;
    expect(fix.how).toBe("spread");
    expect(fix.values).toEqual({ a: 333, b: 334, c: 333 });
  });
  it("scales figures down when too much was assigned", () => {
    const fix = fixRemainder({ a: 600, b: 600 }, ORDER, 1000, 0)!;
    expect(fix.how).toBe("scale");
    expect(fix.values).toEqual({ a: 500, b: 500 });
  });
  it("has nothing to fix when figures already add up", () => {
    expect(fixRemainder({ a: 500, b: 500 }, ORDER, 1000)).toBeNull();
  });
  it("fixed figures pass validation", () => {
    const fix = fixRemainder({ a: 3333, b: 3333 }, ORDER, 10000)!;
    expect(validateEntry(entry(1000, [["a", 1000]], { type: "percent", percents: fix.values }), g)).toEqual([]);
  });
});

describe("balances", () => {
  it("sum to zero for the sample group, which uses every split type", () => {
    const g = sampleGroup(1_800_000_000_000);
    expect(new Set(g.entries.map((e) => e.split.type))).toEqual(new Set(["equal", "exact", "percent", "shares", "itemized"]));
    expect(new Set(g.entries.map((e) => e.kind))).toEqual(new Set(["expense", "income", "transfer"]));
    for (const e of g.entries) {
      expect(validateEntry(e, g)).toEqual([]);
      const r = computeEntry(e, g);
      expect(total(r.net)).toBe(0);
      expect(total(r.shares)).toBe(e.amount);
      expect(total(r.paid)).toBe(e.amount);
    }
    const balances = computeBalances(g);
    expect(total(balances)).toBe(0);
    expect(Object.values(balances).some((v) => v !== 0)).toBe(true);
  });
  it("explain themselves: the breakdown adds up to the balance", () => {
    const g = sampleGroup(1_800_000_000_000);
    const balances = computeBalances(g);
    for (const m of g.members) {
      const b = memberBreakdown(g, m.id);
      expect(b.net).toBe(balances[m.id]);
      expect(b.paid - b.share + b.sent - b.received - b.incomeHeld + b.incomeShare).toBe(b.net);
      expect(sum(b.lines.map((l) => l.net))).toBe(b.net);
    }
  });
  it("stay at zero with many awkward amounts", () => {
    let seed = 42;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const entries: Entry[] = [];
    for (let i = 0; i < 300; i++) {
      const amount = 1 + Math.floor(rnd() * 99999);
      const first = Math.floor(amount * rnd());
      const kinds: Split[] = [
        { type: "equal", members: ORDER.filter(() => rnd() > 0.3).concat("a") },
        { type: "shares", shares: { a: 1 + Math.floor(rnd() * 300), b: Math.floor(rnd() * 300), c: 100 } },
        { type: "percent", percents: { a: 3333, b: 3333, c: 3334 } },
        {
          type: "itemized",
          items: [
            { id: "1", name: "x", amount: first, members: ["a", "b", "c"] },
            { id: "2", name: "y", amount: amount - first, members: ["b"] },
          ],
          tax: 0,
          tip: 0,
        },
      ];
      entries.push(
        entry(
          amount,
          [
            ["a", first],
            ["c", amount - first],
          ],
          kinds[i % kinds.length],
          {
            id: `r${i}`,
            currency: i % 5 === 0 ? "EUR" : "USD",
            rate: i % 5 === 0 ? 1 + rnd() : 1,
            kind: i % 11 === 0 ? "income" : "expense",
          },
        ),
      );
    }
    const g = group(entries);
    for (const e of entries) expect(total(computeEntry(e, g).net)).toBe(0);
    const balances = computeBalances(g);
    expect(total(balances)).toBe(0);
    const after = applyTransfers(balances, settle(balances, ORDER));
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
  });
});

describe("settle up", () => {
  const clears = (balances: Record<string, number>) => {
    const transfers = settle(balances);
    const after = applyTransfers(balances, transfers);
    expect(Object.values(after).every((v) => v === 0)).toBe(true);
    expect(transfers.every((t) => t.amount > 0 && t.from !== t.to)).toBe(true);
    return transfers;
  };
  it("returns nothing when everyone is settled", () => {
    expect(settle({ a: 0, b: 0 })).toEqual([]);
    expect(settle({})).toEqual([]);
  });
  it("settles two people with one payment", () => {
    expect(clears({ a: 500, b: -500 })).toEqual([{ from: "b", to: "a", amount: 500 }]);
  });
  it("only asks debtors to pay creditors", () => {
    const balances: Record<string, number> = { a: 700, b: -200, c: -500 };
    for (const t of clears(balances)) {
      expect(balances[t.from]).toBeLessThan(0);
      expect(balances[t.to]).toBeGreaterThan(0);
    }
  });
  it("pairs people whose balances cancel out exactly", () => {
    const transfers = clears({ a: 500, b: 300, c: 200, d: -300, e: -200, f: -500 });
    expect(transfers).toHaveLength(3);
  });
  it("uses the fewest payments when a subset cancels out on its own", () => {
    // {a, b, c} and {d, e, f, g} each sum to zero: 2 + 3 = 5 payments instead of 6.
    const transfers = clears({ a: 1000, b: -400, c: -600, d: 700, e: 800, f: -1100, g: -400 });
    expect(transfers).toHaveLength(5);
  });
  it("beats the largest-with-largest heuristic where that one is not optimal", () => {
    // +10 +6 +3 | −9 −5 −5. Largest with largest needs 5 payments (9→10, 5→6, 5→3, then two more to
    // tidy up); the subsets {10, −5, −5} and {6, 3, −9} each cancel out, so 2 + 2 = 4 is enough.
    const transfers = clears({ a: 1000, b: 600, c: 300, d: -900, e: -500, f: -500 });
    expect(transfers).toHaveLength(4);
  });
  it("never needs more than n − 1 payments", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let round = 0; round < 200; round++) {
      const n = 2 + Math.floor(rnd() * 9);
      const balances: Record<string, number> = {};
      let running = 0;
      for (let i = 0; i < n - 1; i++) {
        const v = Math.floor(rnd() * 20001) - 10000;
        balances[`m${i}`] = v;
        running += v;
      }
      balances[`m${n - 1}`] = -running;
      const nonZero = Object.values(balances).filter((v) => v !== 0).length;
      const transfers = clears(balances);
      expect(transfers.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
    }
  });
  it("matches a brute-force minimum on small groups", () => {
    const minimum = (values: number[]): number => {
      const v = values.filter((x) => x !== 0);
      if (v.length === 0) return 0;
      let best = Infinity;
      for (let i = 1; i < v.length; i++) {
        if (v[0] * v[i] < 0) {
          const next = v.slice(1);
          next[i - 1] += v[0];
          best = Math.min(best, 1 + minimum(next));
        }
      }
      return best;
    };
    let seed = 99;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let round = 0; round < 150; round++) {
      const n = 3 + Math.floor(rnd() * 5);
      const values: number[] = [];
      for (let i = 0; i < n - 1; i++) values.push(Math.floor(rnd() * 13) - 6);
      values.push(-values.reduce((a, b) => a + b, 0));
      const balances = Object.fromEntries(values.map((v, i) => [`m${i}`, v * 100]));
      expect(clears(balances)).toHaveLength(minimum(values));
    }
  });
  it("still clears large groups", () => {
    const balances: Record<string, number> = {};
    let running = 0;
    for (let i = 0; i < 39; i++) {
      balances[`m${i}`] = (i % 2 === 0 ? 1 : -1) * (100 + i * 37);
      running += balances[`m${i}`];
    }
    balances.last = -running;
    expect(clears(balances).length).toBeLessThanOrEqual(39);
  });
  it("refuses balances that do not sum to zero", () => {
    expect(() => settle({ a: 100, b: -50 })).toThrow();
  });
  it("clears the sample group", () => {
    const g = sampleGroup(1_800_000_000_000);
    const balances = computeBalances(g);
    const transfers = clears(balances);
    expect(transfers.length).toBeLessThanOrEqual(3);
  });
});

describe("stats and filters", () => {
  const g = sampleGroup(1_800_000_000_000);
  it("totals by category, member and month agree with each other", () => {
    const s = computeStats(g);
    expect(sum(s.byCategory.map((c) => c.total))).toBe(s.total);
    expect(sum(s.byMonth.map((m) => m.total))).toBe(s.total);
    expect(sum(s.byMember.map((m) => m.paid))).toBe(s.total);
    expect(sum(s.byMember.map((m) => m.share))).toBe(s.total);
    expect(s.count).toBe(g.entries.filter((e) => e.kind !== "transfer").length);
    expect(s.byMonth.map((m) => m.month)).toEqual(["2026-10"]);
  });
  it("filters by text, member, category, type and date", () => {
    expect(filterEntries(g, { query: "octopus" }).map((e) => e.description)).toEqual(["Seafood dinner"]);
    expect(filterEntries(g, { category: "transport" })).toHaveLength(2);
    expect(filterEntries(g, { kind: "transfer" })).toHaveLength(1);
    expect(filterEntries(g, { from: "2026-10-11", to: "2026-10-11" })).toHaveLength(3);
    expect(filterEntries(g, { memberId: "m-theo" }).some((e) => e.description === "Hire car to Sintra")).toBe(false);
    expect(filterEntries(g, { memberId: "m-priya" }).some((e) => e.description === "Pharmacy")).toBe(true);
  });
});

describe("quick bill splitter", () => {
  it("splits evenly with a tip", () => {
    const r = quickSplit(10000, 3, 15);
    expect(r.tip).toBe(1500);
    expect(r.grandTotal).toBe(11500);
    expect(r.perPerson).toEqual([3834, 3833, 3833]);
  });
  it("supports uneven shares and fractional tips", () => {
    const r = quickSplit(8000, 3, 12.5, [2, 1, 1]);
    expect(r.tip).toBe(1000);
    expect(r.perPerson).toEqual([4500, 2250, 2250]);
    expect(sum(quickSplit(9999, 7, 18, [1, 1.5, 1, 2, 1, 1, 0.5]).perPerson)).toBe(quickSplit(9999, 7, 18).grandTotal);
  });
  it("copes with odd input", () => {
    expect(quickSplit(1000, 0, -5).perPerson).toEqual([1000]);
    expect(quickSplit(0, 4, 20).perPerson).toEqual([0, 0, 0, 0]);
  });
});
