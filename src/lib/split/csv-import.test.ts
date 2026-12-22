import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "../../i18n";
import { guessCategory } from "./categories";
import { computeBalances, computeEntry } from "./compute";
import { buildEntries, foreignCurrencies, guessPlan, type Left, namesIn, readDay, readTable } from "./csv-import";
import { entryRows, toCsv } from "./export";
import { sampleGroup } from "./sample";
import { sanitizeGroup } from "./share";
import type { Group } from "./types";

const empty = (currency = "EUR"): Group => ({ id: "g", name: "Trip", currency, emoji: "🧾", color: "coral", members: [], entries: [], deleted: {}, createdAt: 0, updatedAt: 0 });
/** Reads a list with the first guess and puts it into the group. */
function bring(text: string, into = empty(), options = {}) {
  const table = readTable(text);
  if (!table) throw new Error("no table");
  const plan = guessPlan(table, into);
  const result = buildEntries(table, plan, into, { now: 1000, ...options });
  const group = { ...into, members: result.members, entries: [...into.entries, ...result.entries] };
  const balances = computeBalances(group);
  const named = Object.fromEntries(group.members.map((member) => [member.name, balances[member.id]]));
  return { table, plan, group, named, ...result };
}
const reasons = (left: Left[]) => left.map(({ line, why }) => `${line} ${why}`);

afterEach(() => setDictionary("en", {}));

describe("reading a table", () => {
  it("finds the separator and respects quotes", () => {
    expect(readTable('\uFEFFDate;What;Betrag\r\n2026-01-01;"Bread; and ""butter""";3,50\r\n')).toEqual({ header: ["Date", "What", "Betrag"], rows: [{ line: 2, cells: ["2026-01-01", 'Bread; and "butter"', "3,50"] }] });
    expect(readTable("a\tb\n1\t2")?.header).toEqual(["a", "b"]);
    // A cell with a line break in it does not start a new line of the list.
    expect(readTable('a,b\n"one\ntwo",2\n3,4')?.rows).toEqual([{ line: 2, cells: ["one\ntwo", "2"] }, { line: 4, cells: ["3", "4"] }]);
  });
  it("refuses what is not a table", () => {
    expect(readTable("")).toBeNull();
    expect(readTable("just a sentence")).toBeNull();
    expect(readTable("only,a,header")).toBeNull();
  });
  it("skips a title above the header", () => {
    expect(readTable("My trip\n\nDate,What,Amount\n2026-01-01,Bread,3\n")?.header).toEqual(["Date", "What", "Amount"]);
  });
});

describe("days", () => {
  it("reads the usual ways to write them", () => {
    expect(readDay("2026-10-08T12:30:00Z", true)?.day).toBe("2026-10-08");
    expect(readDay("8.10.2026", true)?.day).toBe("2026-10-08");
    expect(readDay("10/08/2026", false)).toEqual({ day: "2026-10-08", unsure: true });
    expect(readDay("25/12/26", false)).toEqual({ day: "2026-12-25", unsure: false });
    expect(readDay("8 Oct 2026", true)?.day).toBe("2026-10-08");
    expect(readDay("October 8, 2026", true)?.day).toBe("2026-10-08");
    expect(readDay("31/02/2026", true)).toBeNull();
    expect(readDay("0202-10-08", true)).toBeNull();
    expect(readDay("soon", true)).toBeNull();
  });
});

describe("amounts that cannot be meant", () => {
  it("are left out with the reason, so that the group can always be read again", () => {
    const list = "Date,What,Amount,Currency,Paid by\n2026-10-08,Bread,3.00,EUR,Ana\n2026-10-08,Villa,90000000000.00,USD,Ana\n2026-10-08,Island,99999999999999.00,EUR,Tom";
    const { group, left } = bring(list, empty(), { rates: { USD: 900 } });
    expect(reasons(left)).toEqual(["3 rate", "4 amount"]);
    expect(group.entries.map((entry) => entry.description)).toEqual(["Bread"]);
    expect(() => sanitizeGroup(group, 0, true)).not.toThrow();
  });
});

describe("a list from Splitwise", () => {
  const text = `Date,Description,Category,Cost,Currency,Ana,Tom,Mira

2026-10-08,Dinner,Dining out,60.00,EUR,40.00,-20.00,-20.00
2026-10-09,Taxi,Taxi,15.00,EUR,-5.00,10.00,-5.00
2026-10-09,Tickets,Entertainment - Other,90.00,EUR,20.00,-30.00,10.00
2026-10-10,Tom paid Ana,Payment,20.00,EUR,-20.00,20.00,0.00
2026-10-12,Total balance, , ,EUR,35.00,-20.00,-15.00
`;
  it("keeps every balance as it was", () => {
    const { named, entries, left, plan } = bring(text);
    expect(plan).toMatchObject({ meaning: "net", currency: "EUR", mark: "." });
    expect(entries.map((entry) => [entry.description, entry.kind, entry.category, entry.amount])).toEqual([
      ["Dinner", "expense", "food", 6000],
      ["Taxi", "expense", "transport", 1500],
      ["Tickets", "expense", "fun", 9000],
      ["Tom paid Ana", "transfer", "other", 2000],
    ]);
    expect(named).toEqual({ Ana: 3500, Tom: -2000, Mira: -1500 });
    expect(reasons(left)).toEqual(["7 total"]);
  });
  it("finds out who paid and who shared", () => {
    const { entries, group } = bring(text);
    const id = (name: string) => group.members.find((member) => member.name === name)!.id;
    expect(entries[0].payers).toEqual([{ memberId: id("Ana"), amount: 6000 }]);
    expect(entries[0].split).toEqual({ type: "equal", members: [id("Ana"), id("Tom"), id("Mira")] });
    // Two people are owed something: both have paid, and the total is still the total.
    expect(computeEntry(entries[2], group).net).toEqual({ [id("Ana")]: 2000, [id("Tom")]: -3000, [id("Mira")]: 1000 });
    expect(entries[2].payers.reduce((sum, payer) => sum + payer.amount, 0)).toBe(9000);
  });
  it("matches people who are in the group already", () => {
    const into = { ...empty(), members: [{ id: "x", name: "ANA" }] };
    const { members } = bring(text, into);
    expect(members.map((member) => member.name)).toEqual(["ANA", "Tom", "Mira"]);
    const { named } = bring(text, { ...empty(), members: [{ id: "x", name: "Anastasia" }] }, { people: { Ana: "x" } });
    expect(named).toEqual({ Anastasia: 3500, Tom: -2000, Mira: -1500 });
  });
  it("does not add the same list twice", () => {
    const once = bring(text);
    const twice = bring(text, once.group);
    expect(twice.entries).toEqual([]);
    expect(reasons(twice.left)).toEqual(["3 known", "4 known", "5 known", "6 known", "7 total"]);
    expect(bring(text, once.group, { again: true }).entries).toHaveLength(4);
  });
});

describe("other lists", () => {
  it("shares a plain list between everyone who paid something", () => {
    const { named, entries, plan } = bring("Datum;Beschreibung;Betrag;Bezahlt von\n03.12.2026;Miete;1.250,00;Ana\n24.12.2026;Gans;80,40;Tom\n");
    expect(plan).toMatchObject({ meaning: "all", mark: ",", dayFirst: true, dayUnsure: false });
    expect(entries.map((entry) => [entry.date, entry.amount, entry.category])).toEqual([["2026-12-03", 125000, "rent"], ["2026-12-24", 8040, "other"]]);
    expect(named).toEqual({ Ana: 58480, Tom: -58480 });
  });
  it("reads names in one column", () => {
    const { named, plan } = bring("When,What,Price,Paid by,For\n2026-01-02,Taxi,30,Ana,\"Tom, Mira\"\n2026-01-03,Beer,12,Tom,everyone\n");
    expect(plan.meaning).toBe("names");
    expect(named).toEqual({ Ana: 2600, Tom: -700, Mira: -1900 });
  });
  it("reads a column with the share of each person", () => {
    const { named, plan, left } = bring("Date,Title,Amount,Payer,Ana,Tom\n2026-01-02,Hotel,100,Ana,40,60\n2026-01-03,Odd one,100,Ana,40,20\n");
    expect(plan.meaning).toBe("share");
    expect(named).toEqual({ Ana: 6000, Tom: -6000 });
    expect(reasons(left)).toEqual(["3 sum"]);
  });
  it("asks which part of a date is the day only when it matters", () => {
    expect(bring("Date,What,Amount,Paid by\n03/04/2026,Tea,3,Ana").plan).toMatchObject({ dayFirst: true, dayUnsure: true });
    expect(bring("Date,What,Amount,Paid by\n03/04/2026,Tea,3,Ana\n03/25/2026,Tea,3,Ana").plan).toMatchObject({ dayFirst: false, dayUnsure: false });
    expect(bring("Date,What,Amount,Paid by\n05/05/2026,Tea,3,Ana").plan.dayUnsure).toBe(false);
  });
  it("says why a line is left out", () => {
    const { left, entries } = bring("Date,What,Amount,Paid by,Currency\n2026-01-02,Tea,abc,Ana,EUR\nnever,Tea,3,Ana,EUR\n2026-01-02,Tea,3,,EUR\n2026-01-02,Curry,20,Ana,GBP\n2026-01-02,Free,0,Ana,EUR\n2026-01-02,Good,5,Ana,EUR");
    expect(reasons(left)).toEqual(["2 amount", "3 day", "4 payer", "5 rate", "6 amount"]);
    expect(entries).toHaveLength(1);
  });
  it("converts other currencies at the rate that was typed", () => {
    const text = "Date,What,Amount,Paid by,Currency\n2026-01-02,Curry,20,Ana,GBP\n2026-01-02,Tea,3,Tom,EUR";
    const table = readTable(text)!;
    const plan = guessPlan(table, empty());
    expect(foreignCurrencies(table, plan, "EUR")).toEqual(["GBP"]);
    const { named, entries } = bring(text, empty(), { rates: { GBP: 1.2 } });
    expect(entries[0]).toMatchObject({ currency: "GBP", amount: 2000, rate: 1.2 });
    expect(named).toEqual({ Ana: 1050, Tom: -1050 });
  });
  it("takes money that came back as a refund", () => {
    const { entries, named } = bring("Date,What,Amount,Paid by\n2026-01-02,Train,40,Ana\n2026-01-05,Train refund,-10,Tom");
    expect(entries[1]).toMatchObject({ kind: "income", amount: 1000 });
    expect(named).toEqual({ Ana: 2500, Tom: -2500 });
  });
  it("collects the names in the order they appear", () => {
    const table = readTable("When,What,Price,Paid by,For\n2026-01-02,Taxi,30,Ana,Tom & Mira\n2026-01-02,Taxi,30,ana and Jo,Tom")!;
    expect(namesIn(table, guessPlan(table, empty()))).toEqual(["Ana", "Tom", "Mira", "Jo"]);
  });
});

describe("odd cents", () => {
  it("stay with whom the other app gave them to", () => {
    const { named, entries } = bring("Date,Description,Category,Cost,Currency,Ana,Tom,Mira\n2026-01-02,Taxi,Taxi,10.00,EUR,6.66,-3.33,-3.33\n2026-01-03,Bus,Bus,10.00,EUR,-3.34,6.67,-3.33\n2026-01-04,Tram,Bus,10.00,EUR,-3.33,-3.33,6.66");
    expect(named).toEqual({ Ana: -1, Tom: 1, Mira: 0 });
    expect(entries.map((entry) => entry.split.type)).toEqual(["equal", "equal", "equal"]);
  });
  it("keeps the amounts when no equal split would fall like that", () => {
    // Two odd cents, for the first and the third of four: going round the table they would be next to each other.
    const { named, entries } = bring("Date,Description,Category,Cost,Currency,Ana,Tom,Mira,Jo\n2026-01-02,Taxi,Taxi,38.50,EUR,28.87,-9.62,-9.63,-9.62");
    expect(entries[0].split.type).toBe("exact");
    expect(named).toEqual({ Ana: 2887, Tom: -962, Mira: -963, Jo: -962 });
  });
});

describe("the own export", () => {
  it("comes back with the same balances", () => {
    const sample = sampleGroup(0);
    const { named, entries, left, plan } = bring(toCsv(entryRows(sample)));
    expect(plan.meaning).toBe("paid-share");
    expect(left).toEqual([]);
    expect(entries).toHaveLength(12);
    const wanted = computeBalances(sample);
    // Only the pound entry is worked out from its euros again, so a cent of it may lie elsewhere.
    for (const member of sample.members) expect(Math.abs(named[member.name] - wanted[member.id]), member.name).toBeLessThanOrEqual(1);
    expect(entries.map((entry) => entry.kind)).toEqual(sample.entries.map((entry) => entry.kind));
    expect(entries.map((entry) => entry.category)).toEqual(sample.entries.map((entry) => entry.category));
  }, 10_000);
  it("comes back in another language as well", () => {
    setDictionary("de", { Date: "Datum", Description: "Beschreibung", Amount: "Betrag", Currency: "Währung", Category: "Kategorie", Type: "Typ", Transfer: "Überweisung", "Income / refund": "Einnahme", "{name} paid": "{name} bezahlt", "{name} share": "Anteil {name}", "Food & drink": "Essen und Trinken", Note: "Notiz" });
    const { plan } = bring(toCsv(entryRows(sampleGroup(0))));
    expect(plan.roles.date).toBe(0);
    expect(plan.roles.amount).toBe(4);
  });
  it("can be saved: every imported group passes the check for stored data", () => {
    const { group } = bring(toCsv(entryRows(sampleGroup(0))));
    expect(sanitizeGroup(JSON.parse(JSON.stringify(group)))).toEqual(group);
  });
});

describe("categories from words", () => {
  it.each([["Dining out", "food"], ["Electricity", "utilities"], ["Weekly shop", "groceries"], ["Gas/fuel", "transport"], ["Miete Dezember", "rent"], ["Kinokarten", "fun"], ["аптека", "health"], ["Bus ticket", "transport"], ["ăn tối", "food"], ["Carpet", "other"], ["Business cards", "other"]])("%s", (words, id) => expect(guessCategory(words)).toBe(id));
});
