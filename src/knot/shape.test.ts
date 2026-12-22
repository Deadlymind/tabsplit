import { describe, expect, it } from "vitest";
import { sampleGroup } from "@/lib/split/sample";
import { knotOf, lineOf } from "./shape";

const group = sampleGroup(0);
const weekend = { ...group, entries: group.entries.filter((entry) => entry.kind === "expense" && entry.currency === "EUR") };

describe("the knot on the front page", () => {
  const knot = knotOf(weekend);
  it("has nine expenses, twenty-three small debts and three payments", () => {
    expect(weekend.entries).toHaveLength(9);
    expect(knot.debts).toBe(23);
    expect(knot.strands).toHaveLength(23);
    expect(knot.payments.map(({ from, to, amount }) => [from, to, amount])).toEqual([
      ["m-jonas", "m-maya", 9431],
      ["m-priya", "m-maya", 9336],
      ["m-theo", "m-maya", 19933],
    ]);
  });
  it("leads every strand onto the line of a payment", () => {
    for (const strand of knot.strands) {
      const payment = knot.payments[strand.payment ?? -1];
      const ends = [payment.from, payment.to].map((id) => knot.seats.find((seat) => seat.id === id)?.at);
      expect(ends).toContainEqual(strand.loose[0]);
      expect(ends).toContainEqual(strand.loose[6]);
      expect(lineOf(strand, 0)).toMatch(/^M[\d.-]+ [\d.-]+C([\d.-]+ ){11}[\d.-]+$/);
    }
  });
  it("keeps the labels of the payments apart", () => {
    for (const one of knot.payments) for (const other of knot.payments) if (one !== other) expect(Math.hypot(one.at[0] - other.at[0], one.at[1] - other.at[1])).toBeGreaterThan(12);
  });
});

describe("other knots", () => {
  it("draw nothing when nobody owes anything, and end in the middle when all debts cancel out", () => {
    expect(knotOf({ ...group, entries: [] })).toMatchObject({ strands: [], payments: [], debts: 0 });
    const [first] = weekend.entries;
    const back = { ...first, id: "back", payers: [{ memberId: "m-maya", amount: 100 }], amount: 100, split: { type: "exact" as const, amounts: { "m-theo": 100 } } };
    const forth = { ...back, id: "forth", payers: [{ memberId: "m-theo", amount: 100 }], split: { type: "exact" as const, amounts: { "m-maya": 100 } } };
    const knot = knotOf({ ...group, entries: [back, forth] });
    expect(knot.payments).toEqual([]);
    expect(knot.strands.map((strand) => strand.payment)).toEqual([null, null]);
  });
  it("stay readable with hundreds of entries", () => {
    const many = { ...group, entries: Array.from({ length: 200 }, (_, i) => ({ ...weekend.entries[i % 9], id: `e${i}` })) };
    expect(knotOf(many).strands).toHaveLength(60);
  });
});
