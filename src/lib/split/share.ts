import { t } from "../../i18n";
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { withCurrency } from "./budget";
import { isDay, repairDay } from "./dates";
import { MOST_MONEY } from "./money";
import { memberInUse } from "./stats";
import type { Budget, Entry, Every, Group, ItemLine, Member, Payer, Repeat, Split } from "./types";

export const FILE_APP = "tabsplit";
export const FILE_VERSION = 1;

/** Longer links than this are often cut off by chat and mail apps. */
export const SHARE_WARN_LENGTH = 2000;
/** Hard limit for the length of a share link; bigger groups have to travel as a file. */
export const SHARE_MAX_LENGTH = 30000;
export const SHARE_PARAM = "g";

/** Far more than the storage of a browser holds, so that a backup of the app always opens again. */
const MAX_MEMBERS = 1000;
const MAX_ENTRIES = 50_000;
const MAX_ITEMS = 5000;
const MAX_REPEATS = 100;

export class ImportError extends Error {}

function fail(message: string): never {
  throw new ImportError(message);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function text(v: unknown, max: number, fallback = ""): string {
  return typeof v === "string" ? v.slice(0, max) : fallback;
}

function amount(v: unknown): number {
  return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= MOST_MONEY ? v : fail("An amount in this file is not a whole number of cents.");
}

function time(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

function id(v: unknown): string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v) && !(v in Object.prototype) ? v : fail("This file contains an id that is not valid.");
}

function amountMap(v: unknown, known: Set<string>): Record<string, number> {
  if (!isObject(v)) fail("A split in this file is not valid.");
  const out: Record<string, number> = {};
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    if (!known.has(k)) fail("An entry mentions someone who is not in the group.");
    const n = amount(raw);
    if (n > 0) out[k] = n;
  }
  return out;
}

function memberList(v: unknown, known: Set<string>): string[] {
  if (!Array.isArray(v)) fail("A split in this file is not valid.");
  const out: string[] = [];
  for (const raw of v as unknown[]) {
    if (typeof raw !== "string" || !known.has(raw)) fail("An entry mentions someone who is not in the group.");
    if (!out.includes(raw)) out.push(raw);
  }
  return out;
}

function sanitizeSplit(v: unknown, known: Set<string>): Split {
  if (!isObject(v)) fail("A split in this file is not valid.");
  switch (v.type) {
    case "equal":
      return { type: "equal", members: memberList(v.members, known) };
    case "exact":
      return { type: "exact", amounts: amountMap(v.amounts, known) };
    case "percent":
      return { type: "percent", percents: amountMap(v.percents, known) };
    case "shares":
      return { type: "shares", shares: amountMap(v.shares, known) };
    case "itemized": {
      if (!Array.isArray(v.items) || v.items.length > MAX_ITEMS) fail("A receipt in this file is not valid.");
      const items: ItemLine[] = (v.items as unknown[]).map((raw) => {
        if (!isObject(raw)) fail("A receipt in this file is not valid.");
        return { id: id(raw.id), name: text(raw.name, 120), amount: amount(raw.amount), members: memberList(raw.members, known) };
      });
      return { type: "itemized", items, tax: amount(v.tax ?? 0), tip: amount(v.tip ?? 0) };
    }
    default:
      return fail("This file uses a kind of split that this version does not know.");
  }
}

/** What an entry and the pattern of a repeating one have in common. */
function sanitizeWhat(v: Record<string, unknown>, known: Set<string>): Repeat["entry"] {
  const kind = v.kind === "income" || v.kind === "transfer" ? v.kind : v.kind === "expense" ? "expense" : fail("An entry has an unknown type.");
  if (!Array.isArray(v.payers)) fail("An entry in this file is not valid.");
  const payers: Payer[] = (v.payers as unknown[]).map((raw) => {
    if (!isObject(raw) || typeof raw.memberId !== "string" || !known.has(raw.memberId)) fail("An entry mentions someone who is not in the group.");
    return { memberId: raw.memberId as string, amount: amount(raw.amount) };
  });
  const rate = typeof v.rate === "number" && Number.isFinite(v.rate) && v.rate > 0 ? v.rate : 1;
  const currency = typeof v.currency === "string" && /^[A-Z]{3}$/.test(v.currency) ? v.currency : fail("An entry has a currency that is not valid.");
  const note = text(v.note, 500);
  return {
    kind,
    description: text(v.description, 200),
    amount: amount(v.amount),
    currency,
    rate,
    category: text(v.category, 40, "other") || "other",
    payers,
    split: sanitizeSplit(v.split, known),
    ...(note ? { note } : {}),
  };
}

function sanitizeEntry(v: unknown, known: Set<string>, now: number): Entry {
  if (!isObject(v)) fail("An entry in this file is not valid.");
  // The 31st of February becomes the 28th: a slip in one date is no reason to refuse the whole group.
  const date = (typeof v.date === "string" && repairDay(v.date)) || fail("An entry has a date that is not valid.");
  const createdAt = time(v.createdAt, now);
  return { id: id(v.id), date, ...sanitizeWhat(v, known), createdAt, updatedAt: time(v.updatedAt, createdAt) };
}

const day = (v: unknown): string | null => (typeof v === "string" && isDay(v) ? v : null);

/** A pattern that cannot be read is left out: the entries it made are kept in any case. */
function sanitizeRepeats(v: unknown, known: Set<string>, now: number): Repeat[] {
  const out: Repeat[] = [];
  for (const raw of Array.isArray(v) ? v.slice(0, MAX_REPEATS) : []) {
    try {
      if (!isObject(raw) || !isObject(raw.entry)) continue;
      const [anchor, from, until] = [day(raw.anchor), day(raw.from), day(raw.until)];
      const every = (["week", "fortnight", "month", "year"] as const).find((one): one is Every => one === raw.every);
      const ruleId = id(raw.id);
      if (!anchor || !from || !every || ruleId.length > 24 || out.some((one) => one.id === ruleId)) continue;
      const createdAt = time(raw.createdAt, now);
      out.push({ id: ruleId, every, anchor, from, ...(until ? { until } : {}), entry: sanitizeWhat(raw.entry, known), createdAt, updatedAt: time(raw.updatedAt, createdAt) });
    } catch (error) {
      if (!(error instanceof ImportError)) throw error;
    }
  }
  return out;
}

function sanitizeBudgets(v: unknown): Record<string, Budget> {
  const out: Record<string, Budget> = {};
  if (!isObject(v)) return out;
  for (const [category, raw] of Object.entries(v)) {
    if (!/^[a-z]{1,20}$/.test(category) || !isObject(raw)) continue;
    if (typeof raw.amount === "number" && Number.isSafeInteger(raw.amount) && raw.amount > 0 && raw.amount <= MOST_MONEY) {
      const at = time(raw.at, 0);
      out[category] = { amount: raw.amount, per: raw.per === "month" ? "month" : "group", ...(at ? { at } : {}) };
    }
  }
  return out;
}

/** Optional parts are only written when there is something in them, as in groups from before they existed. */
function withExtras(group: Group, repeats: Repeat[], budgets: Record<string, Budget>): Group {
  return { ...group, ...(repeats.length ? { repeats } : {}), ...(Object.keys(budgets).length ? { budgets } : {}) };
}

/**
 * Checks untrusted data (a file or a link) and returns a clean group, or throws an ImportError.
 * `ownData` is this device's own storage: the size caps guard imports, and must not hide a group the app itself let grow.
 */
export function sanitizeGroup(v: unknown, now: number = Date.now(), ownData = false): Group {
  if (!isObject(v)) fail("This does not look like a TabSplit group.");
  if (!Array.isArray(v.members) || !Array.isArray(v.entries)) fail("This does not look like a TabSplit group.");
  if (!ownData && (v.members.length > MAX_MEMBERS || v.entries.length > MAX_ENTRIES)) fail("That file is too large to be a TabSplit group.");
  const members: Member[] = [];
  const known = new Set<string>();
  for (const raw of v.members as unknown[]) {
    if (!isObject(raw)) fail("A member in this file is not valid.");
    const memberId = id(raw.id);
    if (known.has(memberId)) fail("Two members in this file share an id.");
    known.add(memberId);
    members.push({ id: memberId, name: text(raw.name, 60).trim() || t("Someone") });
  }
  const seen = new Set<string>();
  const entries = (v.entries as unknown[]).map((raw) => {
    const e = sanitizeEntry(raw, known, now);
    if (seen.has(e.id)) fail("Two entries in this file share an id.");
    seen.add(e.id);
    return e;
  });
  const deleted: Record<string, number> = {};
  if (isObject(v.deleted)) {
    for (const [k, t] of Object.entries(v.deleted)) {
      if (/^[A-Za-z0-9_-]{1,40}$/.test(k) && typeof t === "number" && Number.isFinite(t)) deleted[k] = t;
    }
  }
  const createdAt = time(v.createdAt, now);
  const group: Group = {
    id: id(v.id),
    name: text(v.name, 80).trim() || t("Untitled group"),
    currency: typeof v.currency === "string" && /^[A-Z]{3}$/.test(v.currency) ? v.currency : fail("The group currency is not valid."),
    emoji: text(v.emoji, 16) || "🧾",
    color: typeof v.color === "string" && /^[a-z0-9-]{1,20}$/.test(v.color) ? v.color : "lime",
    members,
    entries,
    deleted,
    createdAt,
    updatedAt: time(v.updatedAt, createdAt),
  };
  return withExtras(group, sanitizeRepeats(v.repeats, known, now), sanitizeBudgets(v.budgets));
}

/** Keep damaged saves recoverable, including records that are no longer valid JSON. */
export function serializeUnreadable(records: readonly string[]): string {
  const groups = records.map((record) => {
    try {
      return JSON.parse(record) as unknown;
    } catch {
      return record;
    }
  });
  return JSON.stringify(groups, null, 2);
}

/** The JSON file written by "Export group". */
export function serializeGroup(group: Group, now: number = Date.now()): string {
  return JSON.stringify({ app: FILE_APP, version: FILE_VERSION, exportedAt: new Date(now).toISOString(), group }, null, 2);
}

/** Reads a file made by {@link serializeGroup}. Throws an ImportError with a message fit for a toast. */
export function parseGroupFile(content: string): Group {
  let data: unknown;
  try {
    data = JSON.parse(content);
  } catch {
    fail("This file is not valid JSON.");
  }
  if (!isObject(data)) fail("This does not look like a TabSplit group.");
  if (data.app === FILE_APP) {
    if (typeof data.version === "number" && data.version > FILE_VERSION) fail("This file was made by a newer version of TabSplit.");
    return sanitizeGroup(data.group);
  }
  return sanitizeGroup(data);
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Compressed snapshot of a group for the part of a share link after `#g=`. */
export function encodeShare(group: Group): string {
  return toBase64Url(deflateSync(strToU8(JSON.stringify(group)), { level: 9 }));
}

export function decodeShare(payload: string): Group {
  let data: unknown;
  try {
    // Nobody gets a link of this length from TabSplit. Unpacked it could fill the memory.
    if (payload.length > 4 * SHARE_MAX_LENGTH) throw new Error("too long");
    data = JSON.parse(strFromU8(inflateSync(fromBase64Url(payload))));
  } catch {
    fail("This share link is incomplete or damaged. Ask for it again, or for the group as a file.");
  }
  return sanitizeGroup(data);
}

/** Reads the snapshot from a URL hash such as "#g=…". Returns null when there is none. */
export function shareFromHash(hash: string): string | null {
  const match = /(?:^#|&)g=([A-Za-z0-9_-]+)/.exec(hash);
  return match ? match[1] : null;
}

export type ShareLink = { url: string; length: number; tooLong: boolean; warn: boolean };

export function buildShareLink(group: Group, base: string): ShareLink {
  const url = `${base}#${SHARE_PARAM}=${encodeShare(group)}`;
  return { url, length: url.length, tooLong: url.length > SHARE_MAX_LENGTH, warn: url.length > SHARE_WARN_LENGTH };
}

/**
 * Two copies that keep their balances in different currencies cannot be combined: nobody knows the rate. It happens
 * when both changed the currency while their copy was still empty.
 */
export const canMerge = (local: Group, incoming: Group): boolean => local.currency === incoming.currency || local.entries.length === 0 || incoming.entries.length === 0;

/** Under this name the group remembers that a budget was removed. No id looks like it. */
export const budgetMark = (category: string): string => `budget-${category}`;

/**
 * Combines two copies of the same group. Entries and members are matched by id; where both
 * sides have an entry the one edited last wins, and an entry deleted on either side after
 * its last edit stays deleted. So does a member, unless an entry of the other copy needs them.
 * Group details come from whichever copy changed last. Not every copy knows repeats and budgets:
 * that one is missing does not mean that it was removed.
 */
export function mergeGroups(local: Group, incoming: Group, now: number = Date.now()): Group {
  const newer = incoming.updatedAt > local.updatedAt ? incoming : local;
  const older = newer === local ? incoming : local;
  const people: Member[] = newer.members.map((m) => ({ ...m }));
  for (const m of older.members) if (!people.some((x) => x.id === m.id)) people.push({ ...m });

  const deleted: Record<string, number> = { ...local.deleted };
  for (const [k, t] of Object.entries(incoming.deleted)) deleted[k] = Math.max(deleted[k] ?? 0, t);

  const byId = new Map<string, Entry>();
  for (const e of local.entries) byId.set(e.id, e);
  for (const e of incoming.entries) {
    const mine = byId.get(e.id);
    if (!mine || e.updatedAt > mine.updatedAt) byId.set(e.id, e);
  }
  const entries: Entry[] = [];
  for (const e of byId.values()) {
    if (deleted[e.id] !== undefined && deleted[e.id] >= e.updatedAt) continue;
    delete deleted[e.id];
    entries.push(e);
  }
  entries.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const rules = new Map<string, Repeat>((local.repeats ?? []).map((rule) => [rule.id, rule]));
  for (const rule of incoming.repeats ?? []) if (rule.updatedAt > (rules.get(rule.id)?.updatedAt ?? -1)) rules.set(rule.id, rule);
  const repeats = [...rules.values()].filter((rule) => {
    if (deleted[rule.id] !== undefined && deleted[rule.id] >= rule.updatedAt) return false;
    delete deleted[rule.id];
    return true;
  });
  // The entries of the other copy are worth what they are in its currency.
  const currency = local.entries.length === 0 && incoming.entries.length > 0 ? incoming.currency : local.currency;
  const [first, second] = [newer, older].map((copy) => withCurrency(copy, currency).budgets ?? {});
  const budgets: Record<string, Budget> = {};
  for (const category of new Set([...Object.keys(first), ...Object.keys(second)])) {
    const [a, b] = [first[category], second[category]];
    const budget = !a || (b && (b.at ?? 0) > (a.at ?? 0)) ? b : a;
    const mark = budgetMark(category);
    if (deleted[mark] !== undefined && deleted[mark] >= (budget.at ?? 0)) continue;
    delete deleted[mark];
    if (first[category]) budgets[category] = budget;
  }
  const members = people.filter(({ id: memberId }) => {
    if (deleted[memberId] !== undefined && !memberInUse({ entries, repeats }, memberId)) return false;
    delete deleted[memberId];
    return true;
  });
  const merged: Group = {
    id: local.id,
    name: newer.name,
    currency,
    emoji: newer.emoji,
    color: newer.color,
    members,
    entries,
    deleted,
    createdAt: Math.min(local.createdAt, incoming.createdAt),
    updatedAt: now,
  };
  return withExtras(merged, repeats, budgets);
}

/** Entries that come, change and go, as they are called here, and how many people come. */
export type MergePreview = { added: string[]; updated: string[]; removed: string[]; newMembers: number };

/** What a merge would change in the local copy, for the import dialog. */
export function previewMerge(local: Group, incoming: Group): MergePreview {
  const merged = mergeGroups(local, incoming, 0);
  const before = new Map(local.entries.map((e) => [e.id, e]));
  const kept = new Set(merged.entries.map((e) => e.id));
  const names = (entries: Entry[]) => entries.map((e) => (before.get(e.id) ?? e).description);
  return {
    added: names(merged.entries.filter((e) => !before.has(e.id))),
    updated: names(merged.entries.filter((e) => before.has(e.id) && before.get(e.id)?.updatedAt !== e.updatedAt)),
    removed: names(local.entries.filter((e) => !kept.has(e.id))),
    newMembers: merged.members.filter((m) => !local.members.some((mine) => mine.id === m.id)).length,
  };
}
