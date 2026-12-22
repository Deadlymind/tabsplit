import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "../../i18n";
import { computeBalances, computeEntry, validateEntry } from "./compute";
import { draftAmount, draftFromCopy, draftFromEntry, draftFromQuick, draftIssues, entryFromDraft, inCurrency, lastRate, likelyCategory, newDraft, repeatFrom, ruleOf, saveDraft } from "./draft";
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
  it("with what everybody owes for it", () => {
    const owed = (line: string) => computeEntry(entryFromDraft(quick(line), group), group).shares;
    expect(owed("groceries 40 Maya for Maya, Jonas x2 and Priya")).toEqual({ "m-maya": 1000, "m-jonas": 2000, "m-priya": 1000 });
    expect(owed("groceries 50 Maya, Jonas x1.5")).toEqual({ "m-maya": 2000, "m-jonas": 3000 });
    expect(owed("pizza 24 Maya for all but me")).toEqual({ "m-jonas": 800, "m-priya": 800, "m-theo": 800 });
  });
  it("with the one who is guessed to have paid, where the line speaks of them", () => {
    const { payerId } = newDraft(group);
    const other = group.members.find((member) => member.id !== payerId)!;
    const who = (line: string) => computeEntry(entryFromDraft(quick(line), group), group).shares;
    expect(who(`pizza 24 with ${other.name}`)).toEqual({ [payerId]: 1200, [other.id]: 1200 });
    expect(who("pizza 24 for me")).toEqual({ [payerId]: 2400 });
    expect(Object.keys(who("pizza 24 for all but me"))).toEqual(group.members.map((member) => member.id).filter((id) => id !== payerId));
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

describe("another currency", () => {
  it("keeps the figures that were typed", () => {
    const dollars = newDraft(group, "expense", { currency: "USD", amount: 150000, tax: 1250, exact: { "m-maya": 100, "m-theo": 149 } });
    const yen = inCurrency(dollars, "JPY");
    expect(yen).toMatchObject({ currency: "JPY", amount: 1500, tax: 13, exact: { "m-maya": 1, "m-theo": 1 } });
    expect(inCurrency(yen, "KWD").amount).toBe(1500000);
  });
});

describe("days that cannot be meant", () => {
  const codes = (patch: Parameters<typeof newDraft>[2]) => draftIssues(newDraft(group, "expense", { description: "Rent", amount: 1000, ...patch }), group).map((issue) => issue.code);
  it("asks for a date instead of taking today's", () => {
    expect(codes({ date: "2026-10-10" })).toEqual([]);
    for (const date of ["", "0202-10-10", "2026-02-30", "3026-01-01"]) expect(codes({ date }), date).toEqual(["date"]);
  });
  it("does not let an expense vanish because it ends before it begins", () => {
    expect(codes({ date: "2026-10-10", every: "month", until: "2026-10-10" })).toEqual([]);
    expect(codes({ date: "2026-10-10", every: "month", until: "2026-10-09" })).toEqual(["until"]);
    expect(codes({ date: "2026-10-10", every: "month", until: "0202-10-10" })).toEqual(["until"]);
    // Without a rhythm the field is not there, and what it held does not count.
    expect(codes({ date: "2026-10-10", every: "", until: "2026-01-01" })).toEqual([]);
  });
  it("lets a rule that is running end before one of its entries", () => {
    const { group: flat } = saveDraft(group, newDraft(group, "expense", { description: "Rent", amount: 1000, date: "2026-10-31", every: "month" }), { day: "2026-12-22" });
    const last = flat.entries.at(-1) as Entry;
    expect(last.date).toBe("2026-11-30");
    const ended = { ...draftFromEntry(last, flat), until: "2026-11-01" };
    expect(draftIssues(ended, flat)).toEqual([]);
    expect(saveDraft(flat, ended, { day: "2027-03-01" }).group.entries.map((entry) => entry.date).slice(-2)).toEqual(["2026-10-31", "2026-11-30"]);
  });
});

describe("saving the form", () => {
  const rent = (patch = {}) => newDraft(group, "expense", { description: "Rent", amount: 90000, date: "2026-10-31", every: "month", ...patch });
  const days = (one: { entries: Entry[] }) => one.entries.filter((entry) => entry.description === "Rent").map((entry) => entry.date);

  it("adds a plain entry, and replaces it when it is saved again", () => {
    const draft = newDraft(group, "expense", { description: "Tea", amount: 500 });
    const first = saveDraft(group, draft, { now: 5 }).group;
    expect(first.entries).toHaveLength(group.entries.length + 1);
    const again = saveDraft(first, { ...draftFromEntry(first.entries.at(-1)!, first), amount: 600 }, { now: 6 }).group;
    expect(again.entries).toHaveLength(first.entries.length);
    expect(again.entries.at(-1)).toMatchObject({ description: "Tea", amount: 600, updatedAt: 6 });
  });
  it("adds every entry that has come due, and says when the first one is still ahead", () => {
    const { group: saved, first } = saveDraft(group, rent(), { day: "2026-12-22", now: 5 });
    expect(days(saved)).toEqual(["2026-10-31", "2026-11-30"]);
    expect(first).toBeNull();
    const ahead = saveDraft(group, rent({ date: "2027-01-01" }), { day: "2026-12-22", now: 5 });
    expect(days(ahead.group)).toEqual([]);
    expect(ahead.first).toBe("2027-01-01");
  });
  it("turns an entry that is there into a repeating one without counting it twice", () => {
    const [flat] = group.entries;
    const { group: saved } = saveDraft(group, { ...draftFromEntry(flat, group), every: "year" }, { day: "2026-12-22", now: 5 });
    expect(saved.entries.filter((entry) => entry.description === flat.description).map((entry) => entry.date)).toEqual([flat.date]);
    expect(computeBalances(saved)).toEqual(computeBalances(group));
    expect(saved.deleted[flat.id]).toBe(5);
  });
  it("changes one entry of a rule, or that one and those to come, but never those before", () => {
    const { group: saved } = saveDraft(group, rent(), { day: "2026-12-22", now: 5 });
    const november = saved.entries.find((entry) => entry.date === "2026-11-30")!;
    const dearer = { ...draftFromEntry(november, saved), amount: 95000 };
    expect(dearer.every).toBe("month");
    const amounts = (one: { entries: Entry[] }) => one.entries.filter((entry) => entry.description === "Rent").map((entry) => entry.amount);
    const once = saveDraft(saved, dearer, { day: "2026-12-22", now: 6 }).group;
    expect(amounts(addDue(once, "2026-12-31").group)).toEqual([90000, 95000, 90000]);
    const all = saveDraft(saved, dearer, { forAll: true, day: "2026-12-22", now: 6 }).group;
    expect(amounts(addDue(all, "2026-12-31").group)).toEqual([90000, 95000, 95000]);
  });
  it("takes on another rhythm from today on, and stops when it is told to", () => {
    const { group: saved } = saveDraft(group, rent(), { day: "2026-12-22", now: 5 });
    const november = saved.entries.find((entry) => entry.date === "2026-11-30")!;
    const weekly = saveDraft(saved, { ...draftFromEntry(november, saved), every: "week" }, { day: "2026-12-22", now: 6 }).group;
    // 30 November was a Monday, and so are the next ones.
    expect(days(addDue(weekly, "2027-01-05").group)).toEqual(["2026-10-31", "2026-11-30", "2026-12-28", "2027-01-04"]);
    const stopped = saveDraft(saved, { ...draftFromEntry(november, saved), every: "" }, { day: "2026-12-22", now: 6 }).group;
    expect(stopped.repeats).toEqual([]);
    expect(ruleOf(stopped, november.id)).toBeUndefined();
    expect(days(addDue(stopped, "2027-03-05").group)).toEqual(["2026-10-31", "2026-11-30"]);
  });
});
