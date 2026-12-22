import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "../../i18n";
import { computeBalances, validateEntry } from "./compute";
import { draftAmount, draftFromCopy, draftFromEntry, draftFromQuick, entryFromDraft, lastRate, likelyCategory, newDraft, repeatFrom } from "./draft";
import { readQuick } from "./quick-entry";
import { addDue } from "./repeat";
import { sampleGroup } from "./sample";
import type { Entry } from "./types";

const group = sampleGroup(0);
const quick = (line: string, lang = "en") => draftFromQuick(readQuick(line, group, { today: "2026-12-22", lang }), group);

afterEach(() => setDictionary("en", {}));

describe("an entry in the form and back", () => {
  it("is the same when nothing was changed", () => {
    for (const entry of group.entries) expect(entryFromDraft(draftFromEntry(entry, group), group, entry.updatedAt), entry.description).toEqual(entry);
  });
  it("is the same in a language with a decimal comma", () => {
    setDictionary("de", {});
    const pounds = group.entries[1];
    expect(draftFromEntry(pounds, group).rate).toBe("1,17");
    expect(entryFromDraft(draftFromEntry(pounds, group), group, pounds.updatedAt)).toEqual(pounds);
  });
  it("keeps a repayment with several people whole, also with another amount", () => {
    const entry: Entry = {
      ...group.entries[11],
      amount: 300,
      payers: [{ memberId: "m-theo", amount: 200 }, { memberId: "m-priya", amount: 100 }],
      split: { type: "exact", amounts: { "m-maya": 150, "m-jonas": 150 } },
    };
    const draft = draftFromEntry(entry, group);
    expect(entryFromDraft(draft, group, entry.updatedAt)).toEqual(entry);
    const more = entryFromDraft({ ...draft, amount: 601 }, group);
    expect(validateEntry(more, group)).toEqual([]);
    expect(more.payers.map((payer) => payer.amount)).toEqual([401, 200]);
    // Choosing one person each makes an ordinary repayment of it.
    expect(entryFromDraft({ ...draft, party: null }, group)).toMatchObject({ payers: [{ memberId: "m-theo", amount: 300 }], split: { type: "exact", amounts: { "m-maya": 300 } } });
  });
  it("gives a copy its own id and today's date", () => {
    const copy = draftFromCopy(group.entries[4], group);
    expect(copy).toMatchObject({ isNew: true, description: "Seafood dinner", splitType: "itemized" });
    expect(copy.id).not.toBe("s-5");
    expect(copy.date).not.toBe("2026-10-09");
    expect(draftAmount(copy)).toBe(13348);
  });
});

describe("sensible guesses", () => {
  it("starts with whoever paid last and never with a repayment to oneself", () => {
    expect(newDraft(group).payerId).toBe("m-jonas");
    const transfer = newDraft(group, "transfer", { payerId: "m-maya" });
    expect(transfer.toId).not.toBe("m-maya");
  });
  it("remembers the rate and the category that were used before", () => {
    expect(lastRate(group, "GBP")).toBe("1.17");
    expect(lastRate(group, "USD")).toBe("");
    expect(lastRate(group, "EUR")).toBe("");
    expect(likelyCategory(group, "surf lesson")).toBe("fun");
    const filed = { ...group, entries: [{ ...group.entries[0], description: "Pizza", category: "fun", createdAt: 9 }] };
    expect(likelyCategory(filed, "pizza ")).toBe("fun");
    expect(likelyCategory(filed, "Pizza oven rent")).toBe("food");
  });
});

describe("one line becomes an entry", () => {
  it("with everybody who is named", () => {
    const entry = entryFromDraft(quick("pizza 24 Maya for all but Theo"), group);
    expect(entry).toMatchObject({ description: "Pizza", amount: 2400, category: "food", payers: [{ memberId: "m-maya", amount: 2400 }], split: { type: "equal", members: ["m-maya", "m-jonas", "m-priya"] } });
    expect(validateEntry(entry, group)).toEqual([]);
  });
  it("with the usual guesses for what is not said", () => {
    const entry = entryFromDraft(quick("Taxi 18.50"), group);
    expect(entry).toMatchObject({ amount: 1850, category: "transport", payers: [{ memberId: "m-jonas", amount: 1850 }], split: { type: "equal", members: group.members.map((member) => member.id) } });
  });
  it("with the rate the group used last", () => {
    expect(entryFromDraft(quick("tea £4 Priya"), group)).toMatchObject({ currency: "GBP", rate: 1.17, amount: 400 });
    // A currency that is new needs a rate first, and says so.
    expect(validateEntry(entryFromDraft(quick("tea $4 Priya"), group), group).map((issue) => issue.code)).toEqual(["rate"]);
  });
  it("with two people who both paid", () => {
    const entry = entryFromDraft(quick("tickets 60.01 Maya and Jonas paid"), group);
    expect(entry.payers.map((payer) => payer.amount).reduce((a, b) => a + b, 0)).toBe(6001);
    expect(entry.payers).toHaveLength(2);
    expect(validateEntry(entry, group)).toEqual([]);
  });
});

describe("an entry that comes back", () => {
  it("adds itself for every day that is due", () => {
    const entry = entryFromDraft(newDraft(group, "expense", { description: "Rent", amount: 100000, date: "2026-10-31" }), group);
    const rule = repeatFrom(entry, "month", "2026-12-31", 5);
    const { group: after, added } = addDue({ ...group, repeats: [rule] }, "2027-03-01");
    expect(added.map((one) => one.date)).toEqual(["2026-10-31", "2026-11-30", "2026-12-31"]);
    expect(added.every((one) => one.amount === 100000 && one.description === "Rent")).toBe(true);
    expect(Object.values(computeBalances(after)).reduce((a, b) => a + b, 0)).toBe(0);
  });
});
