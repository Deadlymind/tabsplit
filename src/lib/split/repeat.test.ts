import { describe, expect, it } from "vitest";
import { addDays, addMonths, daysBetween, daysInMonth, isDay, repairDay, weekday } from "./dates";
import { addDue, dueDays, entryIdOf, nextDay, ruleIdOf, templateOf } from "./repeat";
import { sampleGroup } from "./sample";
import type { Group, Repeat } from "./types";

const rule = (patch: Partial<Repeat> = {}): Repeat => ({
  id: "rent",
  every: "month",
  anchor: "2026-01-31",
  from: "2026-01-31",
  entry: { kind: "expense", description: "Rent", amount: 90000, currency: "EUR", rate: 1, category: "rent", payers: [{ memberId: "m-maya", amount: 90000 }], split: { type: "equal", members: ["m-maya", "m-jonas"] } },
  createdAt: 1,
  updatedAt: 1,
  ...patch,
});
const flat = (repeats: Repeat[]): Group => ({ ...sampleGroup(0), entries: [], repeats });

describe("days on the calendar", () => {
  it("knows how long months are", () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2100, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2026, 12)).toBe(31);
  });
  it("counts over the turn of the year and over clock changes", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    // The last Sunday of March and of October, when most of Europe changes its clocks.
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(daysBetween("2026-03-01", "2026-04-01")).toBe(31);
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  });
  it("tells real days from others and repairs them", () => {
    expect(isDay("2026-02-29")).toBe(false);
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2026-13-01")).toBe(false);
    expect(repairDay("2026-02-31")).toBe("2026-02-28");
    expect(repairDay("2026-99-00")).toBe("2026-12-01");
    expect(repairDay("yesterday")).toBeNull();
    expect(weekday("2026-12-22")).toBe(2);
  });
});

describe("repeating expenses", () => {
  it("keeps the 31st and takes the last day of shorter months", () => {
    expect(dueDays(rule(), "2026-06-30")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31", "2026-06-30"]);
  });
  it("counts weeks and fortnights over the turn of the year", () => {
    expect(dueDays(rule({ every: "week", anchor: "2026-12-18", from: "2026-12-18" }), "2027-01-08")).toEqual(["2026-12-18", "2026-12-25", "2027-01-01", "2027-01-08"]);
    expect(dueDays(rule({ every: "fortnight", anchor: "2026-12-18", from: "2026-12-18" }), "2027-01-14")).toEqual(["2026-12-18", "2027-01-01"]);
  });
  it("starts and ends when it should", () => {
    expect(dueDays(rule({ from: "2026-02-01", until: "2026-04-15" }), "2026-12-01")).toEqual(["2026-02-28", "2026-03-31"]);
    expect(dueDays(rule({ anchor: "2027-01-01", from: "2027-01-01" }), "2026-12-22")).toEqual([]);
    // A rule from long ago is not counted from its first day.
    expect(dueDays(rule({ anchor: "1999-05-10", from: "2026-11-01" }), "2026-12-22")).toEqual(["2026-11-10", "2026-12-10"]);
  });
  it("names the next day", () => {
    expect(nextDay(rule(), "2026-02-28")).toBe("2026-03-31");
    expect(nextDay(rule({ every: "year", anchor: "2024-02-29", from: "2024-02-29" }), "2026-12-22")).toBe("2027-02-28");
    expect(nextDay(rule({ until: "2026-03-01" }), "2026-02-28")).toBeNull();
  });
  it("adds each entry once, with the same id on every device", () => {
    const first = addDue(flat([rule()]), "2026-03-31", 50);
    expect(first.added.map((entry) => entry.date)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(first.group.entries[2].id).toBe(entryIdOf("rent", "2026-03-31"));
    expect(ruleIdOf(first.group.entries[2].id)).toBe("rent");
    expect(ruleIdOf("s-12")).toBeNull();
    const again = addDue(first.group, "2026-03-31", 60);
    expect(again.added).toEqual([]);
    expect(again.group).toBe(first.group);
  });
  it("does not bring back an entry that was deleted", () => {
    const group = flat([rule()]);
    group.deleted[entryIdOf("rent", "2026-02-28")] = 40;
    expect(addDue(group, "2026-03-31", 50).added.map((entry) => entry.date)).toEqual(["2026-01-31", "2026-03-31"]);
  });
  it("copies an entry without its day and its id", () => {
    const entry = sampleGroup(0).entries[4];
    const template = templateOf(entry);
    expect(template).toMatchObject({ description: "Seafood dinner", amount: 13348 });
    expect("date" in template).toBe(false);
    expect("id" in template).toBe(false);
    expect(template.split).toEqual(entry.split);
    expect(template.split).not.toBe(entry.split);
  });
});
