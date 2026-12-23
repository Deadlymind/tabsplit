import { beforeEach, describe, expect, it, vi } from "vitest";
// Written by running the store of version 1, the one before the redesign.
import old from "../../e2e/stored-by-version-1.json";
import { computeBalances } from "./split/compute";
import { addDue, templateOf } from "./split/repeat";
import { SAMPLE_GROUP_ID } from "./split/sample";
import type { Entry, Group, Repeat } from "./split/types";
import type * as Store from "./store";

const KEY = "tabsplit.groups";
/** Where the classic design keeps its groups. */
const CLASSIC = "tabsplit:v1";
let kept = new Map<string, string>();
let room = Number.POSITIVE_INFINITY;
let heard = new Map<string, (event: { key?: string | null; persisted?: boolean }) => void>();

/** Opens the app the way a new visit does: nothing in memory, only what the browser kept. */
async function visit() {
  vi.resetModules();
  heard = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (value.length > room) throw new Error("QuotaExceededError");
        kept.set(key, value);
      },
      removeItem: (key: string) => void kept.delete(key),
    },
    addEventListener: (name: string, listener: () => void) => heard.set(name, listener),
  });
  return import("./store");
}
const inStorage = () => (JSON.parse(kept.get(KEY) ?? '{"groups":[]}') as { groups: Group[]; unreadable: string[] }).groups;
const draft = { name: "Trip", currency: "EUR", emoji: "🧾", color: "coral", members: ["Ana", "Tom"] };
const expense = (group: Group, patch: Partial<Entry> = {}): Entry => ({
  id: "e1", kind: "expense", description: "Tea", amount: 500, currency: "EUR", rate: 1, date: "2026-12-01", category: "food",
  payers: [{ memberId: group.members[0].id, amount: 500 }], split: { type: "equal", members: group.members.map((member) => member.id) }, createdAt: 1, updatedAt: 1, ...patch,
});

beforeEach(() => {
  kept = new Map();
  room = Number.POSITIVE_INFINITY;
});

describe("groups that are stored", () => {
  it("open with every entry and the same balances", async () => {
    kept.set(KEY, JSON.stringify(old));
    const store = await visit();
    expect(store.getGroups()).toEqual(old.groups);
    const [flat, lisbon] = store.getGroups();
    const byName = (group: Group) => Object.fromEntries(group.members.map((member) => [member.name, computeBalances(group)[member.id]]));
    expect(byName(flat)).toEqual({ Nina: 44292, Omar: -1324, Lucía: -42968 });
    expect(byName(lisbon)).toEqual({ Maya: 15370, Jonas: 7238, Priya: -4344, Theo: -18264 });
  });
  it("stay as they were stored when something else changes, and gain nothing they did not have", async () => {
    kept.set(KEY, JSON.stringify(old));
    const store = await visit();
    store.createGroup(draft);
    expect(inStorage().slice(1)).toEqual(old.groups);
    expect((await visit()).getGroups()).toHaveLength(3);
  });
  it("are kept as text when they cannot be read", async () => {
    kept.set(KEY, JSON.stringify({ groups: [old.groups[0], { id: "x", members: "broken" }] }));
    const store = await visit();
    const told: number[] = [];
    expect(store.getGroups()).toHaveLength(1);
    store.onLoadProblem((count) => told.push(count));
    expect(told).toEqual([1]);
    expect(kept.get(KEY)).toContain("broken");
    store.createGroup(draft);
    expect(kept.get(KEY)).toContain("broken");
  });
  it("lose nothing because of a day that does not exist", async () => {
    const damaged = structuredClone(old);
    damaged.groups[0].entries[0].date = "2026-02-31";
    kept.set(KEY, JSON.stringify(damaged));
    expect((await visit()).getGroups()[0].entries[0].date).toBe("2026-02-28");
  });
});

describe("groups of the classic design", () => {
  const [flat] = old.groups;
  const inClassic = (change: (data: { groups: Group[]; unreadable: string[] }) => void) => {
    const data = JSON.parse(kept.get(CLASSIC) ?? '{"groups":[],"unreadable":[]}') as { groups: Group[]; unreadable: string[] };
    change(data);
    kept.set(CLASSIC, JSON.stringify(data));
  };
  it("are here at the first visit, and stay there as they are", async () => {
    const text = JSON.stringify(old);
    kept.set(CLASSIC, text);
    const store = await visit();
    // The example, which nobody has touched, is not one of theirs.
    expect(store.getGroups()).toEqual([flat]);
    store.saveEntry(flat.id, expense(store.getGroups()[0]));
    store.removeEntry(flat.id, flat.entries[0].id);
    expect(kept.get(CLASSIC)).toBe(text);
    // The next visit finds nothing new and gives nothing back that was deleted.
    expect((await visit()).getGroups()[0].entries.map((entry) => entry.id).sort()).toEqual(["e1", ...flat.entries.slice(1).map((entry) => entry.id)].sort());
  });
  it("bring what is new, also while the page is open", async () => {
    kept.set(CLASSIC, JSON.stringify(old));
    const store = await visit();
    store.saveEntry(flat.id, expense(store.getGroups()[0]));
    inClassic(({ groups }) => groups[0].entries.push(expense(flat as Group, { id: "there", description: "Bin bags", updatedAt: Date.now() })));
    heard.get("storage")?.({ key: CLASSIC });
    expect(inStorage()[0].entries.map((entry) => entry.id).sort()).toEqual(["e1", "there", ...flat.entries.map((entry) => entry.id)].sort());
    expect(store.getGroups()).toEqual(inStorage());
    inClassic(({ groups }) => groups.unshift({ ...(flat as Group), id: "second", name: "Boat" }));
    heard.get("pageshow")?.({ persisted: true });
    expect(store.getGroups().map((group) => group.name)).toEqual(["Boat", "Flat 12b"]);
    // Nothing of that can be undone by accident.
    expect(store.undo()).toBeNull();
  });
  it("say which entries were changed in both, and one step back gives the own version", async () => {
    kept.set(CLASSIC, JSON.stringify(old));
    const store = await visit();
    const [rent] = flat.entries as Entry[];
    store.saveEntry(flat.id, { ...rent, amount: 140000, payers: [{ ...rent.payers[0], amount: 140000 }], updatedAt: Date.now() });
    inClassic(({ groups }) => {
      groups[0].entries[0] = { ...rent, description: "Rent, new contract", updatedAt: Date.now() + 5000 };
      groups[0].entries.push(expense(flat as Group, { id: "there" }));
    });
    const next = await visit();
    const told: unknown[] = [];
    expect(next.getGroup(flat.id)?.entries.find((entry) => entry.id === rent.id)?.amount).toBe(135000);
    next.onChangedTwice((found) => told.push(found));
    expect(told).toEqual([{ names: ["Rent, new contract"], back: true }]);
    expect(next.undo()).not.toBeNull();
    const group = next.getGroup(flat.id);
    expect(group?.entries.find((entry) => entry.id === rent.id)?.amount).toBe(140000);
    expect(group?.entries.some((entry) => entry.id === "there")).toBe(true);
    // The question does not come back.
    const again = await visit();
    again.onChangedTwice((found) => told.push(found));
    expect(told).toHaveLength(1);
    expect(again.getGroup(flat.id)?.entries.find((entry) => entry.id === rent.id)?.amount).toBe(140000);
    // An older change over there is named too, but the one here stays and there is no way back to offer.
    inClassic(({ groups }) => {
      groups[0].entries[0] = { ...rent, description: "Rent, again", updatedAt: 5 };
    });
    heard.get("storage")?.({ key: CLASSIC });
    expect(told.slice(1)).toEqual([{ names: ["Rent November"], back: false }]);
    expect(again.undo()).toBeNull();
  });
  it("say it on the next visit when nobody could hear it, and offer no wrong step back", async () => {
    kept.set(CLASSIC, JSON.stringify(old));
    const store = await visit();
    const [rent] = flat.entries as Entry[];
    store.saveEntry(flat.id, { ...rent, description: "Rent here", updatedAt: Date.now() });
    inClassic(({ groups }) => {
      groups[0].entries[0] = { ...rent, description: "Rent there", updatedAt: Date.now() + 5000 };
    });
    // A page without a list of groups, such as the one about privacy.
    (await visit()).getGroups();
    const next = await visit();
    const told: unknown[] = [];
    next.onChangedTwice((found) => told.push(found));
    expect(told).toEqual([{ names: ["Rent there"], back: false }]);
    (await visit()).onChangedTwice((found) => told.push(found));
    expect(told).toHaveLength(1);
    // Where something else was done since, one step back would take that away instead.
    next.saveEntry(flat.id, { ...rent, description: "Rent here", updatedAt: Date.now() + 7000 });
    inClassic(({ groups }) => {
      groups[0].entries[0] = { ...rent, description: "Rent once more", updatedAt: Date.now() + 9000 };
    });
    const last = await visit();
    last.createGroup(draft);
    last.onChangedTwice((found) => told.push(found));
    expect(told.slice(1)).toEqual([{ names: ["Rent once more"], back: false }]);
    expect(last.undo()?.()).toBe("Trip created");
  });
  it("go with everything else that is cleared, and come back letter by letter", async () => {
    const text = JSON.stringify({ ...old, unreadable: ["{broken"] });
    kept.set(CLASSIC, text);
    const store = await visit();
    expect(store.getGroups()).toHaveLength(1);
    const before = [...kept];
    store.clearGroups();
    expect([...kept]).toEqual([]);
    store.undo();
    expect(Object.fromEntries(kept)).toEqual(Object.fromEntries(before));
    expect(kept.get(CLASSIC)).toBe(text);
    store.redo();
    expect([...kept.keys()]).toEqual([KEY]);
    expect(inStorage()).toEqual([]);
    // Something new over there is not written over by the way back.
    inClassic(({ groups }) => groups.push({ ...(flat as Group), id: "second", name: "Boat" }));
    const later = kept.get(CLASSIC);
    store.undo();
    expect(store.getGroups()).toHaveLength(1);
    expect(kept.get(CLASSIC)).toBe(later);
    expect((await visit()).getGroups().map((group) => group.name)).toEqual(["Boat", "Flat 12b"]);
  });
  it("are looked at again on the next visit when there was no room for them", async () => {
    kept.set(CLASSIC, JSON.stringify(old));
    (await visit()).getGroups();
    const [groups, seen] = [KEY, "tabsplit.classic"].map((key) => kept.get(key)?.length ?? 0);
    expect(groups).toBeGreaterThan(seen);
    kept = new Map([[CLASSIC, JSON.stringify(old)]]);
    // Room for the note that they were seen, but not for the groups.
    room = groups - 1;
    expect((await visit()).getGroups()).toHaveLength(1);
    expect([...kept.keys()]).toEqual([CLASSIC]);
    room = Number.POSITIVE_INFINITY;
    expect((await visit()).getGroups()).toHaveLength(1);
    expect(inStorage()).toHaveLength(1);
  });
});

describe("one step back", () => {
  it("takes back what was done last, and does it again", async () => {
    const store = await visit();
    const group = store.createGroup(draft);
    store.saveEntry(group.id, expense(group), () => "Tea added");
    store.removeEntry(group.id, "e1", () => "Tea deleted");
    expect(store.getGroup(group.id)?.entries).toEqual([]);
    expect(store.undo()?.()).toBe("Tea deleted");
    expect(store.getGroup(group.id)?.entries).toHaveLength(1);
    // A deleted entry leaves a mark for merging. It has to go as well.
    expect(store.getGroup(group.id)?.deleted).toEqual({});
    expect(store.undo()?.()).toBe("Tea added");
    expect(store.undo()?.()).toBe("Trip created");
    expect(store.undo()).toBeNull();
    expect(store.getGroups()).toEqual([]);
    store.redo();
    store.redo();
    expect(store.getGroup(group.id)?.entries).toHaveLength(1);
    expect(inStorage()[0].entries).toHaveLength(1);
  });
  it("forgets what could be done again once something new happens", async () => {
    const store = await visit();
    const group = store.createGroup(draft);
    store.addMember(group.id, "Mira");
    store.undo();
    store.addMember(group.id, "Jo");
    expect(store.redo()).toBeNull();
    expect(store.getGroup(group.id)?.members.map((member) => member.name)).toEqual(["Ana", "Tom", "Jo"]);
  });
  it("brings a deleted group and cleared groups back", async () => {
    kept.set(KEY, JSON.stringify({ ...old, unreadable: ["{broken"] }));
    const store = await visit();
    store.removeGroup(old.groups[0].id);
    expect(store.getGroups()).toHaveLength(1);
    store.undo();
    expect(store.getGroups()).toEqual(old.groups);
    store.clearGroups();
    expect(kept.has(KEY)).toBe(false);
    store.undo();
    expect(store.getGroups()).toEqual(old.groups);
    expect(kept.get(KEY)).toContain("{broken");
  });
  it("joins the letters of a name into one step", async () => {
    const store = await visit();
    const group = store.createGroup(draft);
    for (const name of ["T", "Tr", "Tri", "Trio"]) store.updateGroup(group.id, { name });
    expect(store.getGroup(group.id)?.name).toBe("Trio");
    store.undo();
    expect(store.getGroup(group.id)?.name).toBe("Trip");
  });
});

describe("two pages at once", () => {
  it("does not write over what the other page has saved", async () => {
    const store = await visit();
    const group = store.createGroup(draft);
    // The other page adds an entry, and this one has not heard of it yet.
    const other = JSON.parse(kept.get(KEY) as string);
    other.groups[0].entries.push(expense(group));
    kept.set(KEY, JSON.stringify(other));
    store.addMember(group.id, "Mira");
    expect(inStorage()[0].entries).toHaveLength(1);
    expect(inStorage()[0].members).toHaveLength(3);
    // Going back now must not take the entry of the other page away.
    store.undo();
    expect(inStorage()[0].entries).toHaveLength(1);
    expect(store.undo()).toBeNull();
  });
  it("does not go a step back over it either", async () => {
    const store = await visit();
    const group = store.createGroup(draft);
    store.addMember(group.id, "Mira");
    const other = JSON.parse(kept.get(KEY) as string);
    other.groups[0].entries.push(expense(group));
    kept.set(KEY, JSON.stringify(other));
    expect(store.undo()).toBeNull();
    expect(inStorage()[0].entries).toHaveLength(1);
    expect(store.getGroup(group.id)?.members).toHaveLength(3);
    expect(store.redo()).toBeNull();
  });
  it("shows what the other page has saved", async () => {
    const store = await visit();
    store.getGroups();
    kept.set(KEY, JSON.stringify(old));
    heard.get("storage")?.({ key: KEY });
    expect(store.getGroups()).toHaveLength(2);
  });
});

describe("the sample group", () => {
  it("can be looked at without being stored, and is stored once it changes", async () => {
    const store = await visit();
    expect(store.getGroup(SAMPLE_GROUP_ID)?.entries).toHaveLength(12);
    expect(store.getGroups()).toEqual([]);
    expect(kept.has(KEY)).toBe(false);
    store.removeEntry(SAMPLE_GROUP_ID, "s-1");
    expect(store.getGroups()).toHaveLength(1);
    expect(store.getGroup(SAMPLE_GROUP_ID)?.entries).toHaveLength(11);
    store.undo();
    expect(store.getGroups()).toEqual([]);
    expect(store.getGroup(SAMPLE_GROUP_ID)?.entries).toHaveLength(12);
  });
});

describe("a full or blocked storage", () => {
  it("says so and keeps the work on the page", async () => {
    const store = await visit();
    const said: string[] = [];
    store.onSaveFailed((message) => said.push(message));
    const group = store.createGroup(draft);
    room = 10;
    store.addMember(group.id, "Mira");
    expect(said).toHaveLength(1);
    expect(store.getGroup(group.id)?.members).toHaveLength(3);
    room = Number.POSITIVE_INFINITY;
    store.addMember(group.id, "Jo");
    expect(inStorage()[0].members).toHaveLength(4);
  });
});

describe("people and repeating expenses", () => {
  const rule = (group: Group, patch: Partial<Repeat> = {}): Repeat => ({ id: "rent", every: "month", anchor: "2020-01-01", from: "2099-01-01", entry: templateOf(expense(group)), createdAt: 1, updatedAt: 1, ...patch });
  const repeat = (store: typeof Store, groupId: string, one: Repeat, day: string) => store.patchGroup(groupId, (group) => addDue({ ...group, repeats: [...(group.repeats ?? []), one] }, day).group, () => "Repeats");
  it("does not let anybody go who is named in an entry or in a repeating one", async () => {
    const store = await visit();
    const group = store.createGroup({ ...draft, members: ["Ana", "Tom", "Mira"] });
    const [ana, , mira] = group.members;
    repeat(store, group.id, { ...rule(group), entry: { ...rule(group).entry, split: { type: "equal", members: [ana.id] } } }, "2026-12-22");
    expect(store.removeMember(group.id, ana.id)).toBeNull();
    expect(store.removeMember(group.id, mira.id)?.name).toBe("Mira");
  });
  it("adds what is due on the next visit, once", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 22, 12));
    const store = await visit();
    const group = store.createGroup(draft);
    repeat(store, group.id, rule(group, { anchor: "2026-11-30", from: "2026-11-30" }), "2026-12-22");
    expect(inStorage()[0].entries).toHaveLength(1);
    vi.setSystemTime(new Date(2027, 1, 28, 0, 5));
    const later = await visit();
    const found = later.catchUp();
    expect(found[0].added.map((entry) => entry.date)).toEqual(["2026-12-30", "2027-01-30", "2027-02-28"]);
    expect(later.catchUp()).toEqual([]);
    expect(inStorage()[0].entries).toHaveLength(4);
    // Not a step of its own: there is nothing to take back.
    expect(later.undo()).toBeNull();
    vi.useRealTimers();
  });
  it("keeps due entries when an older step is taken back", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 22, 12));
    const store = await visit();
    const group = store.createGroup(draft);
    repeat(store, group.id, rule(group, { anchor: "2026-12-22", from: "2026-12-22", every: "week" }), "2026-12-22");
    store.addMember(group.id, "Mira");
    vi.setSystemTime(new Date(2026, 11, 29, 12));
    store.catchUp();
    store.undo();
    expect(store.getGroup(group.id)?.members).toHaveLength(2);
    expect(store.getGroup(group.id)?.entries.map((entry) => entry.date)).toEqual(["2026-12-22", "2026-12-29"]);
    vi.useRealTimers();
  });
});
