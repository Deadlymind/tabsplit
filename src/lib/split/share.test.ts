import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { computeBalances } from "./compute";
import { balanceRows, entryRows, groupSheets, settlementRows, toCsv, toXlsx } from "./export";
import { sampleGroup } from "./sample";
import {
  ImportError,
  buildShareLink,
  canMerge,
  decodeShare,
  encodeShare,
  mergeGroups,
  parseGroupFile,
  previewMerge,
  sanitizeGroup,
  serializeGroup,
  shareFromHash,
} from "./share";
import { templateOf } from "./repeat";
import type { Entry, Group, Repeat } from "./types";

const NOW = 1_800_000_000_000;
const sample = () => sampleGroup(NOW);

describe("JSON export and import", () => {
  it("restores the group exactly", () => {
    const g = sample();
    const restored = parseGroupFile(serializeGroup(g, NOW));
    expect(restored).toEqual(g);
    expect(computeBalances(restored)).toEqual(computeBalances(g));
  });
  it("opens its own backup, however long the list has grown", () => {
    const group = sample();
    const [entry] = group.entries;
    const members = [...group.members, ...Array.from({ length: 120 }, (_, i) => ({ id: `x${i}`, name: `Guest ${i}` }))];
    const long = { ...group, members, entries: Array.from({ length: 6000 }, (_, i) => ({ ...entry, id: `e${i}` })) };
    expect(parseGroupFile(serializeGroup(long))).toEqual(long);
  });
  it("rejects files that are not groups", () => {
    expect(() => parseGroupFile("not json")).toThrow(ImportError);
    expect(() => parseGroupFile("[1,2,3]")).toThrow(ImportError);
    expect(() => parseGroupFile(JSON.stringify({ app: "tabsplit", version: 99, group: sample() }))).toThrow(/newer version/);
  });
  it("rejects entries that mention unknown people or broken amounts", () => {
    const g = sample();
    const bad = structuredClone(g);
    bad.entries[0].payers[0].memberId = "nobody";
    expect(() => sanitizeGroup(bad)).toThrow(/not in the group/);
    const fractional = structuredClone(g);
    fractional.entries[0].amount = 12.5;
    expect(() => sanitizeGroup(fractional)).toThrow(ImportError);
    const dupe = structuredClone(g);
    dupe.entries[1].id = dupe.entries[0].id;
    expect(() => sanitizeGroup(dupe)).toThrow(/share an id/);
  });
  it("drops fields it does not know", () => {
    const g = sample() as Group & { extra?: string };
    g.extra = "<script>";
    expect("extra" in sanitizeGroup(g)).toBe(false);
  });
});

describe("share links", () => {
  it("round-trip a group through the URL hash", () => {
    const g = sample();
    const link = buildShareLink(g, "https://example.com/app/");
    expect(link.tooLong).toBe(false);
    expect(link.url.startsWith("https://example.com/app/#g=")).toBe(true);
    const payload = shareFromHash(new URL(link.url).hash)!;
    expect(/^[A-Za-z0-9_-]+$/.test(payload)).toBe(true);
    const restored = decodeShare(payload);
    expect(restored).toEqual(g);
    expect(computeBalances(restored)).toEqual(computeBalances(g));
  });
  it("is much smaller than the JSON", () => {
    const g = sample();
    expect(encodeShare(g).length).toBeLessThan(JSON.stringify(g).length / 2);
  });
  it("flags groups that are too big for a link", () => {
    const g = sample();
    const template = g.entries[0];
    for (let i = 0; i < 3000; i++) {
      g.entries.push({ ...template, id: `x${i}`, description: `Entry ${i} ${Math.sin(i).toString(36)}`, amount: 1000 + i * 7 });
    }
    expect(buildShareLink(g, "https://example.com/app/").tooLong).toBe(true);
  });
  it("rejects damaged links", () => {
    expect(() => decodeShare("AAAA")).toThrow(ImportError);
    expect(() => decodeShare(encodeShare(sample()).slice(0, 40))).toThrow(ImportError);
    expect(shareFromHash("#other=1")).toBeNull();
    expect(shareFromHash("")).toBeNull();
  });
});

describe("merge", () => {
  const edit = (g: Group, id: string, patch: Partial<Entry>, at: number): Group => ({
    ...g,
    updatedAt: at,
    entries: g.entries.map((e) => (e.id === id ? { ...e, ...patch, updatedAt: at } : e)),
  });
  it("is a no-op for identical copies", () => {
    const g = sample();
    const merged = mergeGroups(g, structuredClone(g), NOW + 1);
    expect(merged.entries).toHaveLength(g.entries.length);
    expect(computeBalances(merged)).toEqual(computeBalances(g));
    expect(previewMerge(g, structuredClone(g))).toEqual({ added: [], updated: [], removed: [], newMembers: 0 });
  });
  it("keeps additions from both sides and the latest edit of each entry", () => {
    const base = sample();
    const extra: Entry = { ...base.entries[2], id: "new-local", description: "Tram tickets", createdAt: NOW + 5, updatedAt: NOW + 5 };
    const local = { ...base, entries: [...base.entries, extra], updatedAt: NOW + 5 };
    const remoteNew: Entry = { ...base.entries[2], id: "new-remote", description: "Museum", createdAt: NOW + 6, updatedAt: NOW + 6 };
    let remote = edit(structuredClone(base), "s-3", { description: "Taxi (edited)" }, NOW + 10);
    remote = { ...remote, entries: [...remote.entries, remoteNew], members: [...remote.members, { id: "m-new", name: "Iris" }] };
    // What changes is named as it is called here, so that everybody finds it in the list.
    expect(previewMerge(local, remote)).toEqual({ added: ["Museum"], updated: ["Taxi from the airport"], removed: [], newMembers: 1 });
    expect(previewMerge(remote, { ...local, deleted: { "s-3": NOW + 11 }, entries: local.entries.filter((e) => e.id !== "s-3") }).removed).toEqual(["Taxi (edited)"]);
    const merged = mergeGroups(local, remote, NOW + 20);
    expect(merged.entries.map((e) => e.id)).toContain("new-local");
    expect(merged.entries.map((e) => e.id)).toContain("new-remote");
    expect(merged.entries.find((e) => e.id === "s-3")!.description).toBe("Taxi (edited)");
    expect(merged.members.map((m) => m.name)).toContain("Iris");
    expect(Object.values(computeBalances(merged)).reduce((a, b) => a + b, 0)).toBe(0);
  });
  it("does not bring back an entry that was deleted after its last edit", () => {
    const base = sample();
    const local: Group = { ...base, entries: base.entries.filter((e) => e.id !== "s-3"), deleted: { "s-3": NOW + 50 }, updatedAt: NOW + 50 };
    const merged = mergeGroups(local, structuredClone(base), NOW + 60);
    expect(merged.entries.some((e) => e.id === "s-3")).toBe(false);
    // …but an edit made after the deletion wins.
    const remote = edit(structuredClone(base), "s-3", { description: "Taxi, corrected" }, NOW + 70);
    const again = mergeGroups(local, remote, NOW + 80);
    expect(again.entries.find((e) => e.id === "s-3")!.description).toBe("Taxi, corrected");
    expect(again.deleted["s-3"]).toBeUndefined();
  });
});

describe("people and budgets of two copies", () => {
  const withBudgets = (budgets: Group["budgets"], patch: Partial<Group> = {}): Group => ({ ...sample(), budgets, ...patch });
  it("keep budgets that the later copy has never heard of", () => {
    // A copy from the classic design, or from an old file, has no budgets at all. That is no reason to delete them.
    const mine = withBudgets({ food: { amount: 20000, per: "month", at: NOW + 1 } });
    const later: Group = { ...sample(), updatedAt: NOW + 99 };
    expect(mergeGroups(mine, later, NOW + 100).budgets).toEqual(mine.budgets);
    expect(mergeGroups(later, mine, NOW + 100).budgets).toEqual(mine.budgets);
  });
  it("take the later budget of each category, whichever copy is the later one", () => {
    const a = withBudgets({ food: { amount: 100, per: "month", at: 10 }, fun: { amount: 300, per: "group", at: 40 } }, { updatedAt: NOW + 1 });
    const b = withBudgets({ food: { amount: 200, per: "month", at: 20 }, fun: { amount: 400, per: "group", at: 30 }, rent: { amount: 500, per: "month" } }, { updatedAt: NOW + 2 });
    const wanted = { food: { amount: 200, per: "month", at: 20 }, fun: { amount: 300, per: "group", at: 40 }, rent: { amount: 500, per: "month" } };
    expect(mergeGroups(a, b).budgets).toEqual(wanted);
    expect(mergeGroups(b, a).budgets).toEqual(wanted);
  });
  it("leave out a budget that was removed, until it is set again", () => {
    const removed: Group = { ...sample(), deleted: { "budget-food": 50 } };
    expect(mergeGroups(removed, withBudgets({ food: { amount: 100, per: "month", at: 10 } })).budgets).toBeUndefined();
    const again = mergeGroups(removed, withBudgets({ food: { amount: 100, per: "month", at: 60 } }));
    expect([again.budgets?.food.amount, again.deleted]).toEqual([100, {}]);
  });
  it("leave out somebody who was removed, unless an entry over there needs them", () => {
    const guest = { id: "m-guest", name: "Iris" };
    const theirs: Group = { ...sample(), members: [...sample().members, guest] };
    const mine: Group = { ...sample(), deleted: { "m-guest": NOW + 5 }, updatedAt: NOW + 5 };
    expect(mergeGroups(mine, theirs).members.map((m) => m.name)).toEqual(["Maya", "Jonas", "Priya", "Theo"]);
    expect(mergeGroups(mine, theirs).deleted).toEqual({ "m-guest": NOW + 5 });
    // They have paid for something in the meantime.
    const tea: Entry = { ...sample().entries[2], id: "tea", payers: [{ memberId: "m-guest", amount: 3850 }] };
    const merged = mergeGroups(mine, { ...theirs, entries: [...theirs.entries, tea] });
    expect([merged.members.at(-1)?.name, merged.deleted]).toEqual(["Iris", {}]);
    expect(sanitizeGroup(JSON.parse(JSON.stringify(merged))).entries).toHaveLength(13);
    expect(Object.values(computeBalances(merged)).reduce((a, b) => a + b, 0)).toBe(0);
  });
  it("travel with the time they were set", () => {
    const group = withBudgets({ food: { amount: 20000, per: "month", at: NOW } });
    expect(decodeShare(encodeShare(group))).toEqual(group);
  });
});

describe("CSV and XLSX", () => {
  const g = sample();
  it("writes one row per entry with paid and share columns that reconcile", () => {
    const rows = entryRows(g);
    expect(rows).toHaveLength(g.entries.length + 1);
    const header = rows[0] as string[];
    const firstMember = header.indexOf("Maya paid");
    expect(firstMember).toBeGreaterThan(0);
    const balances = computeBalances(g);
    g.members.forEach((m, i) => {
      const paid = rows.slice(1).reduce((a, r) => a + Math.round((r[firstMember + i * 2] as number) * 100), 0);
      const share = rows.slice(1).reduce((a, r) => a + Math.round((r[firstMember + i * 2 + 1] as number) * 100), 0);
      expect(paid - share).toBe(balances[m.id]);
    });
  });
  it("lists balances and the suggested payments", () => {
    expect(balanceRows(g)).toHaveLength(g.members.length + 1);
    expect(settlementRows(g).length).toBeGreaterThan(1);
  });
  it("escapes CSV and neutralises formulas", () => {
    const csv = toCsv(
      [
        ["a", "b"],
        ['He said "hi", twice', "=SUM(A1)"],
        ["line\nbreak", 12.5],
      ],
      false,
    );
    expect(csv).toBe('a,b\r\n"He said ""hi"", twice",\'=SUM(A1)\r\n"line\nbreak",12.5\r\n');
    expect(toCsv([["x"]]).charCodeAt(0)).toBe(0xfeff);
  });
  it("produces a workbook with one sheet per table", () => {
    const zip = unzipSync(toXlsx(groupSheets(g)));
    expect(Object.keys(zip).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
      "xl/worksheets/sheet3.xml",
    ]);
    expect(strFromU8(zip["xl/workbook.xml"])).toContain('name="Settle up"');
    const sheet = strFromU8(zip["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain("Seafood dinner");
    expect(sheet).toContain("<v>133.48</v>");
    expect(sheet).toContain("Pastéis de nata");
  });
});

describe("repeating expenses and budgets on their way", () => {
  const rule = (patch: Partial<Repeat> = {}): Repeat => ({ id: "rent", every: "month", anchor: "2026-10-31", from: "2026-10-31", entry: templateOf(sample().entries[0]), createdAt: NOW, updatedAt: NOW, ...patch });
  const household = (): Group => ({ ...sample(), repeats: [rule()], budgets: { food: { amount: 20000, per: "month" } } });

  it("travel in files and links", () => {
    expect(parseGroupFile(serializeGroup(household(), NOW))).toEqual(household());
    expect(decodeShare(encodeShare(household()))).toEqual(household());
  });
  it("leave no trace in a group without them", () => {
    expect(Object.keys(parseGroupFile(serializeGroup(sample(), NOW)))).toEqual(Object.keys(sample()));
  });
  it("are left out when they are damaged, without losing the group", () => {
    const bad = { ...household(), repeats: [rule({ anchor: "2026-02-31" }), rule({ every: "day" as Repeat["every"] }), { ...rule(), entry: { ...rule().entry, payers: [{ memberId: "nobody", amount: 1 }] } }, null], budgets: { food: { amount: -5, per: "month" }, "no such/thing": { amount: 5, per: "month" }, fun: { amount: 500, per: "sometimes" } } };
    const read = sanitizeGroup(JSON.parse(JSON.stringify(bad)));
    expect(read.entries).toHaveLength(12);
    expect(read.repeats).toBeUndefined();
    expect(read.budgets).toEqual({ fun: { amount: 500, per: "group" } });
  });
  it("merge by their last change, and a deleted one stays deleted", () => {
    const local = household();
    const newer = { ...household(), repeats: [rule({ every: "week", updatedAt: NOW + 5 }), rule({ id: "gym" })], updatedAt: NOW + 5 };
    const both = mergeGroups(local, newer, NOW + 9);
    expect(both.repeats?.map((one) => [one.id, one.every])).toEqual([["rent", "week"], ["gym", "month"]]);
    const deleted = { ...local, repeats: [], deleted: { rent: NOW + 6 } };
    expect(mergeGroups(deleted, newer, NOW + 9).repeats?.map((one) => one.id)).toEqual(["gym"]);
  });
});

describe("two copies in different currencies", () => {
  it("cannot be merged once both have entries", () => {
    const pounds: Group = { ...sample(), currency: "GBP" };
    expect(canMerge(sample(), pounds)).toBe(false);
    expect(canMerge(sample(), sample())).toBe(true);
    expect(canMerge({ ...sample(), entries: [] }, pounds)).toBe(true);
  });
  it("take the currency of the copy that has the entries", () => {
    const empty: Group = { ...sample(), currency: "GBP", entries: [], updatedAt: NOW + 5 };
    const merged = mergeGroups(empty, sample(), NOW + 9);
    expect(merged.currency).toBe("EUR");
    expect(computeBalances(merged)).toEqual(computeBalances(sample()));
  });
});

describe("dates that do not exist", () => {
  it("become the nearest day that does", () => {
    const g = sample();
    g.entries[0].date = "2026-02-31";
    expect(sanitizeGroup(g).entries[0].date).toBe("2026-02-28");
    g.entries[0].date = "soon";
    expect(() => sanitizeGroup(g)).toThrow(/date/);
  });
});
