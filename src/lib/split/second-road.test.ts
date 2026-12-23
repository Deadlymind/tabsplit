import { describe, expect, it } from "vitest";
import { computeBalances, computeEntry } from "./compute";
import { currencyDecimals } from "./money";
import { applyTransfers, settle } from "./settle";
import type { Entry, Group, Split } from "./types";

// Money worked out once more in another way: by hand, and with whole fractions instead of the remainder rule.
const people = ["Ana", "Ben", "Cleo", "Dan"].map((name) => ({ id: name, name }));
const entry = (id: string, currency: string, rate: number, amount: number, payer: string, split: Split, kind: Entry["kind"] = "expense"): Entry => ({
  id, kind, description: id, amount, currency, rate, date: "2026-12-23", category: "food", payers: [{ memberId: payer, amount }], split, createdAt: 1, updatedAt: 1,
});
const group = (currency: string, entries: Entry[], members = people): Group => ({ id: "g", name: "G", currency, emoji: "🧾", color: "coral", members, entries, deleted: {}, createdAt: 0, updatedAt: 0 });
const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0);

describe("by hand", () => {
  it.each([
    ["EUR", 1000, [333, 333, 334]],
    ["JPY", 1000, [333, 333, 334]],
    ["KRW", 100_000, [33_333, 33_333, 33_334]],
    ["KWD", 10_000, [3333, 3333, 3334]],
    ["BHD", 1, [0, 0, 1]],
  ])("%s by three leaves nothing over", (currency, amount, shares) => {
    const three = people.slice(0, 3);
    const one = group(currency, [entry("tea", currency, 1, amount, "Ana", { type: "equal", members: three.map(({ id }) => id) })], three);
    const { sharesGroup } = computeEntry(one.entries[0], one);
    expect(Object.values(sharesGroup).concat(Array(3 - Object.keys(sharesGroup).length).fill(0)).sort((a, b) => a - b)).toEqual(shares);
    expect(sum(computeBalances(one))).toBe(0);
  });
  it("a trip in four currencies, with money back, a payment, and somebody who only paid for another", () => {
    const three = { type: "equal", members: ["Ana", "Ben", "Cleo"] } as const;
    const trip = group("EUR", [
      // ¥30,000 at 0.0061 are €183.00: 61.00 each.
      entry("hotel", "JPY", 0.0061, 30_000, "Ben", { ...three, members: [...three.members] }),
      // 12.345 dinars at 3.02 are €37.2819: 37.28, all of it for Dan.
      entry("ticket", "KWD", 3.02, 12_345, "Cleo", { type: "exact", amounts: { Dan: 12_345 } }),
      // ₩50,000 at 0.00062 are €31.00 back: 15.50 for each of the two.
      entry("deposit", "KRW", 0.00062, 50_000, "Dan", { type: "equal", members: ["Ana", "Dan"] }, "income"),
      entry("paid back", "EUR", 1, 2000, "Dan", { type: "exact", amounts: { Cleo: 2000 } }, "transfer"),
    ]);
    // Ana −61 + 15.50, Ben +183 − 61, Cleo −61 + 37.28 − 20, Dan −37.28 − 15.50 + 20.
    expect(computeBalances(trip)).toEqual({ Ana: -4550, Ben: 12_200, Cleo: -4372, Dan: -3278 });
    const payments = settle(computeBalances(trip)).map(({ from, to, amount }) => [from, to, amount]);
    expect(payments.sort()).toEqual([["Ana", "Ben", 4550], ["Cleo", "Ben", 4372], ["Dan", "Ben", 3278]]);
  });
});

describe("with whole fractions", () => {
  it("nobody is further from the exact share than rounding makes, and all balances together are zero", () => {
    let seed = 23;
    const random = (below: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    const codes = ["EUR", "JPY", "KWD", "KRW", "BHD", "USD"];
    // Rates as somebody types them: the digits and where the sign stands.
    const rates: [bigint, number][] = [[1n, 0], [117n, 2], [61n, 4], [302n, 2], [163_425n, 3], [62n, 5]];
    for (let round = 0; round < 150; round += 1) {
      const members = Array.from({ length: 2 + random(8) }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
      const home = codes[random(codes.length)];
      const entries = Array.from({ length: 1 + random(12) }, (_, i) => {
        const currency = random(3) ? home : codes[random(codes.length)];
        const [digits, places] = currency === home ? rates[0] : rates[random(rates.length)];
        const weights = Object.fromEntries(members.map(({ id }) => [id, random(4) * 50]));
        weights[members[random(members.length)].id] = 125;
        const split: Split = random(2) ? { type: "shares", shares: weights } : { type: "equal", members: members.filter(({ id }) => weights[id]).map(({ id }) => id) };
        return { ...entry(`e${round}-${i}`, currency, Number(digits) / 10 ** places, 1 + random(2_000_000), members[random(members.length)].id, split, random(6) ? "expense" : "income"), digits, places };
      });
      const all = group(home, entries, members);
      for (const one of entries) {
        const { totalGroup, sharesGroup, paidGroup } = computeEntry(one, all);
        // In units of the group: amount × rate × 10^(places of the group − places of the entry), as numerator and denominator.
        const [to, from] = [currencyDecimals(home), currencyDecimals(one.currency)];
        const top = BigInt(one.amount) * one.digits * 10n ** BigInt(to);
        const bottom = 10n ** BigInt(one.places + from);
        const rounded = (2n * top + bottom) / (2n * bottom);
        expect(BigInt(totalGroup)).toBe(rounded);
        expect([sum(sharesGroup), sum(paidGroup)]).toEqual([totalGroup, totalGroup]);
        const weight = (id: string) => (one.split.type === "shares" ? one.split.shares[id] : one.split.type === "equal" && one.split.members.includes(id) ? 1 : 0);
        const whole = members.reduce((all, { id }) => all + weight(id), 0);
        // One unit of the entry's own currency, and one of the group's.
        const unit = Number(one.digits * 10n ** BigInt(to)) / Number(bottom);
        for (const { id } of members) expect(Math.abs((sharesGroup[id] ?? 0) - (Number(rounded) * weight(id)) / whole)).toBeLessThan(unit + 1 + 1e-6);
      }
      const balances = computeBalances(all);
      expect(sum(balances)).toBe(0);
      const payments = settle(balances);
      expect(Object.values(applyTransfers(balances, payments)).every((left) => left === 0)).toBe(true);
      expect(payments.length).toBeLessThan(members.length);
      expect(payments.every(({ amount }) => amount > 0 && Number.isInteger(amount))).toBe(true);
    }
  });
});
