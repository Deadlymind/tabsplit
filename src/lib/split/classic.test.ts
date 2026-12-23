import { describe, expect, it } from "vitest";
// Written by running the store of version 1, which is the classic design.
import old from "../../../e2e/stored-by-version-1.json";
import { NOTHING_SEEN, readClassic, type Seen, seenOf, takeClassic } from "./classic";
import { computeBalances } from "./compute";
import { sampleGroup } from "./sample";
import type { Entry, Group } from "./types";

const T = 1_800_000_000_000;
const flat = old.groups[0] as Group;
const [rent, shop, hostel, last] = flat.entries;
const save = (...groups: Group[]) => JSON.stringify({ groups, unreadable: [] });
const change = (group: Group, patch: Partial<Group>, at = T): Group => ({ ...structuredClone(group), ...patch, updatedAt: at });
const edit = (group: Group, id: string, patch: Partial<Entry>, at = T): Group => change(group, { entries: group.entries.map((entry) => (entry.id === id ? { ...entry, ...patch, updatedAt: at } : entry)) }, at);
const drop = (group: Group, id: string, at = T): Group => change(group, { entries: group.entries.filter((entry) => entry.id !== id), deleted: { ...group.deleted, [id]: at } }, at);
const add = (group: Group, id: string, at = T): Group => change(group, { entries: [...group.entries, { ...group.entries[0], id: id.replace(/ /g, "-"), description: id, createdAt: at, updatedAt: at }] }, at);
const names = (group: Group) => group.entries.map((entry) => entry.description).sort();
const seenAt = (...groups: Group[]): Seen => takeClassic([], NOTHING_SEEN, save(...groups))?.seen ?? NOTHING_SEEN;
/** Takes over a changed group of the classic design, last seen as it is in the file. */
const take = (here: Group, there: Group, before: Group = flat) => {
  const taken = takeClassic([here], seenAt(before), save(there), T + 1000);
  if (!taken) throw new Error("nothing new");
  return { ...taken, group: taken.groups[0] };
};

describe("the first look at the classic design", () => {
  it("takes its groups as they are, and nothing at the second look", () => {
    const text = JSON.stringify(old);
    const taken = takeClassic([], NOTHING_SEEN, text);
    expect(taken?.groups).toEqual([flat]);
    expect([taken?.both, taken?.damaged]).toEqual([[], []]);
    expect(takeClassic(taken?.groups ?? [], seenOf(JSON.stringify(taken?.seen)), text)).toBeNull();
    // Someone who has deleted the group here does not get it back.
    const other = JSON.stringify({ ...old, unreadable: ["{"] });
    expect(takeClassic([], taken?.seen ?? NOTHING_SEEN, other)?.groups).toEqual([]);
  });
  it("leaves the example alone until somebody works with it", () => {
    const example = change(sampleGroup(T), { color: "sky" });
    expect(takeClassic([], NOTHING_SEEN, save(example))?.groups).toEqual([]);
    const used = add(example, "Ferry", T + 5);
    expect(takeClassic([], seenAt(example), save(used))?.groups).toEqual([used]);
  });
  it("keeps what cannot be read, once", () => {
    const text = JSON.stringify({ groups: [flat, { id: "x", members: "broken" }], unreadable: ["{half", JSON.stringify({ ...flat, id: "back" })] });
    const taken = takeClassic([], NOTHING_SEEN, text);
    expect(taken?.groups.map((group) => group.id)).toEqual([flat.id, "back"]);
    expect(taken?.damaged).toEqual(['{"id":"x","members":"broken"}', "{half"]);
    expect(takeClassic([], taken?.seen ?? NOTHING_SEEN, `${text} `)?.damaged).toEqual([]);
    expect(readClassic("not json")).toEqual({ groups: [], damaged: ["not json"] });
    expect(readClassic("[1]").damaged).toEqual(["[1]"]);
    expect(seenOf(null)).toBe(NOTHING_SEEN);
    expect(seenOf('{"mark":1}')).toBe(NOTHING_SEEN);
  });
});

describe("news from the classic design", () => {
  it("brings what was added, changed and deleted there, and touches nothing else", () => {
    const here = change(add(flat, "Only here", T - 10), { budgets: { food: { amount: 9000, per: "month", at: T - 9 } }, color: "coral" }, T - 5);
    const there = drop(edit(add(flat, "Only there"), shop.id, { amount: 7000, payers: [{ ...shop.payers[0], amount: 7000 }] }), last.id);
    const { group, both } = take(here, there);
    expect(names(group)).toEqual(["Only here", "Only there", rent.description, shop.description, hostel.description].sort());
    expect(group.entries.find((entry) => entry.id === shop.id)?.amount).toBe(7000);
    expect([group.budgets, group.color, both]).toEqual([here.budgets, "coral", []]);
    expect(Object.values(computeBalances(group)).reduce((a, b) => a + b, 0)).toBe(0);
  });
  it("does not undo here what has not been touched there", () => {
    // Over there only the name of the group is new, but its time is later than everything here.
    const here = drop(edit(flat, shop.id, { description: "Shop" }, T - 100), rent.id, T - 90);
    const { group, both } = take(here, change(flat, { name: "Flat 12c" }));
    expect(names(group)).toEqual([hostel.description, last.description, "Shop"].sort());
    expect([group.name, both]).toEqual(["Flat 12c", []]);
    // Nothing at all: then nothing is stored anew here either.
    expect(take(here, change(flat, {})).group).toBe(here);
    // It was deleted there long ago, and has come back here since, from a file.
    expect(names(take(flat, add(drop(flat, shop.id, T - 50), "Milk"), drop(flat, shop.id, T - 50)).group)).toContain(shop.description);
  });
  it("takes a new currency as long as nothing is written down", () => {
    const bare = change(flat, { entries: [] }, T - 50);
    expect(take(change(bare, { name: "Home" }, T + 5), change(bare, { currency: "USD" }), bare).group).toMatchObject({ name: "Home", currency: "USD" });
    expect(take(change(bare, { currency: "EUR" }, T - 5), change(bare, { name: "Home" }), bare).group).toMatchObject({ name: "Home", currency: "EUR" });
  });
  it("names what both have changed, and the later one counts", () => {
    const here = edit(edit(flat, shop.id, { description: "Shop here" }, T - 5), rent.id, { description: "Rent here" }, T + 5);
    const there = edit(edit(flat, shop.id, { description: "Shop there" }, T), rent.id, { description: "Rent there" }, T);
    const { group, mine, both } = take(here, there);
    // By the names that can be found in the list.
    expect(both.sort()).toEqual(["Rent here", "Shop there"]);
    expect(names(group)).toEqual(["Rent here", "Shop there", hostel.description, last.description].sort());
    expect(names(mine[0])).toEqual(["Rent here", "Shop here", hostel.description, last.description].sort());
  });
  it("names what one has deleted and the other changed", () => {
    // Deleted here, then changed there: it is back.
    const back = take(drop(flat, shop.id, T - 5), edit(flat, shop.id, { description: "Shop there" }));
    expect([back.both, names(back.group).includes("Shop there"), back.mine[0].entries.length]).toEqual([["Shop there"], true, 3]);
    // Changed here, then deleted there: it is gone, and one step back brings it.
    const gone = take(edit(flat, shop.id, { description: "Shop here" }, T - 5), drop(flat, shop.id));
    expect([gone.both, gone.group.entries.length, names(gone.mine[0]).includes("Shop here")]).toEqual([["Shop here"], 3, true]);
    // The same change on both sides is none.
    expect(take(edit(flat, shop.id, { description: "Shop" }, T - 5), edit(flat, shop.id, { description: "Shop" })).both).toEqual([]);
    expect(take(drop(flat, shop.id, T - 5), drop(flat, shop.id)).both).toEqual([]);
  });
  it("follows somebody who takes a deletion back over there", () => {
    const gone = take(flat, drop(flat, shop.id));
    expect(names(gone.group)).not.toContain(shop.description);
    // The entry is there again as it was, with the time of its last change.
    const back = takeClassic([gone.group], gone.seen, save(change(flat, {}, T + 9)), T + 2000);
    expect([names(back?.groups[0] ?? flat), back?.both]).toEqual([names(flat), []]);
    // Whoever has deleted it here as well is told.
    const twice = takeClassic([drop(gone.group, shop.id, T + 5)], gone.seen, save(change(flat, {}, T + 9)), T + 2000);
    expect([names(twice?.groups[0] ?? flat).includes(shop.description), twice?.both]).toEqual([false, [shop.description]]);
  });
  it("follows people who come, go and get another name", () => {
    const [nina, omar, lucia] = flat.members;
    const guest = { id: "guest", name: "Iris" };
    const before = change(flat, { members: [...flat.members, guest] }, T - 100);
    const there = change(before, { members: [nina, { ...omar, name: "Omar K." }, { ...lucia, name: "Lu" }, { id: "new", name: "Ben" }] });
    const here = change(before, { members: [nina, omar, { ...lucia, name: "Lucía M." }, guest, { id: "own", name: "Ada" }] }, T - 50);
    expect(take(here, there, before).group.members.map((member) => member.name).sort()).toEqual(["Ada", "Ben", "Lu", "Nina", "Omar K."]);
    // Iris stays as long as something here needs her.
    const needed = add(here, "Taxi", T - 40);
    needed.entries[needed.entries.length - 1].payers = [{ memberId: "guest", amount: rent.amount }];
    expect(take(needed, there, before).group.members.map((member) => member.name)).toContain("Iris");
  });
  it("keeps a group in another currency beside the one here, and finds it again", () => {
    const here = change(add(flat, "Tea"), { currency: "EUR" });
    here.entries = here.entries.slice(-1);
    const first = takeClassic([here], seenAt(flat), save(add(flat, "Milk")));
    expect(first?.groups.map((group) => [group.name, group.currency, group.entries.length])).toEqual([["Flat 12b (copy)", "GBP", 5], ["Flat 12b", "EUR", 1]]);
    const second = takeClassic(first?.groups ?? [], first?.seen ?? NOTHING_SEEN, save(add(add(flat, "Milk"), "Bread", T + 5)));
    expect(second?.groups.map((group) => group.entries.length)).toEqual([6, 1]);
  });
  it("brings a group back that was deleted here only when it goes on there", () => {
    const seen = seenAt(flat);
    expect(takeClassic([], seen, save(flat, { ...flat, id: "other", name: "Boat" }))?.groups.map((group) => group.name)).toEqual(["Boat"]);
    expect(takeClassic([], seen, save(add(flat, "Milk")))?.groups.map((group) => group.entries.length)).toEqual([5]);
  });
  it("ends where a list of all changes in their order ends, whoever made them", () => {
    let seed = 11;
    const random = (below: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    for (let round = 0; round < 60; round += 1) {
      let here = structuredClone(flat);
      let there = structuredClone(flat);
      let seen = seenAt(flat);
      /** What an entry was last set to, and null once it is deleted: the second road. */
      const truth = new Map<string, string | null>(flat.entries.map((entry) => [entry.id, entry.description]));
      for (let step = 1; step < 40; step += 1) {
        const at = T + step;
        if (random(5) === 0) {
          const taken = takeClassic([here], seen, save(there), at);
          if (!taken) continue;
          [here] = taken.groups;
          seen = seenOf(JSON.stringify(taken.seen));
          expect(Object.fromEntries(here.entries.map((entry) => [entry.id, entry.description]))).toEqual(Object.fromEntries([...truth].filter(([, value]) => value !== null)));
          expect(Object.values(computeBalances(here)).reduce((a, b) => a + b, 0)).toBe(0);
          continue;
        }
        const side = random(2) ? here : there;
        const act = (group: Group): Group => {
          const { id } = group.entries[random(group.entries.length)];
          const way = group.entries.length < 3 ? 0 : random(3);
          if (way === 0) {
            truth.set(`n${step}`, `n${step}`);
            return add(group, `n${step}`, at);
          }
          truth.set(id, way === 1 ? `v${step}` : null);
          return way === 1 ? edit(group, id, { description: `v${step}` }, at) : drop(group, id, at);
        };
        if (side === here) here = act(here);
        else there = act(there);
      }
    }
  });
});
