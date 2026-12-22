import { addDays, daysBetween, isDay, weekday } from "./dates";
import { CURRENCIES, currencyDecimals, decimalMark, normalizeNumberInput, parseAmount } from "./money";
import { quickWords } from "./quick-words";
import type { EntryKind, Every, Group } from "./types";

/**
 * Reads an entry from one line, the way people say it: "pizza 24 Ana for all but Tom". It never guesses silently:
 * the result says which words were understood as what, and which name in the place of a person fits nobody.
 */
export type QuickPart = "what" | "amount" | "payer" | "people" | "day" | "every";
export type QuickEntry = {
  kind: EntryKind;
  description: string;
  /** Minor units of `currency`, or null when there is no amount in the line. */
  amount: number | null;
  currency: string;
  /** Who paid, or received a refund. Empty when nobody is named. */
  payers: string[];
  /** Who it is for. Null when nobody is named: then it is for everyone. */
  people: string[] | null;
  /** "Tom x2" */
  weights: Record<string, number> | null;
  /** For a repayment: who gets the money. */
  to: string | null;
  day: string | null;
  /** "every month" */
  every: Every | null;
  /** The words that were read as each part, in their order. */
  read: { part: QuickPart; text: string }[];
  /** Words where a person should stand that name nobody in the group. */
  strangers: string[];
};

type Token = { text: string; plain: string; from: number; to: number; used?: QuickPart | "word" };

/** Lower case and without accents, so that "zoe" finds "Zoë". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("’", "'").replaceAll("ı", "i").replaceAll("ß", "ss");

const SYMBOLS: Record<string, string> = { "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR", "₩": "KRW", "₺": "TRY", "₴": "UAH", "₫": "VND", "₪": "ILS", "₱": "PHP", "฿": "THB", "₦": "NGN", "৳": "BDT", "zł": "PLN", "kč": "CZK", "r$": "BRL", $: "USD" };
const SHARED: Record<string, string[]> = { $: ["USD", "CAD", "AUD", "NZD", "SGD", "HKD", "TWD", "MXN", "ARS", "CLP", "COP"], "¥": ["JPY", "CNY"], kr: ["SEK", "NOK", "DKK", "ISK"] };
const CODES = new Set(CURRENCIES.map((currency) => currency.code));

/** The currency a sign stands for. A dollar sign means the dollar of the group, if it has one. */
function currencyOf(sign: string, home: string): string | null {
  const low = sign.toLowerCase();
  if (SHARED[low]?.includes(home)) return home;
  if (SYMBOLS[low]) return SYMBOLS[low];
  const code = sign.toUpperCase();
  return CODES.has(code) ? code : null;
}

const NUMBER = /\d+(?:[.,'’\u00a0\u202f]\d+)*/g;
const SIGN = String.raw`[€£¥₹₩₺₴₫₪₱฿₦৳$]|R\$`;

type Money = { from: number; to: number; amount: number; currency: string; score: number };

/** Finds the number that is the price: the one with a currency, else the one that is not counting anything. */
function findMoney(line: string, home: string, taken: (from: number, to: number) => boolean, nameAt: (index: number) => boolean, words: Set<string>): Money | null {
  const mark = decimalMark();
  let best: Money | null = null;
  // Thousands with a space, as they are written in French, Polish or Russian: "1 200 Ana".
  const text = mark === "," ? line.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0") : line;
  for (const match of text.matchAll(NUMBER)) {
    let from = match.index;
    let to = from + match[0].length;
    if (taken(from, to)) continue;
    const before = text.slice(0, from);
    const after = text.slice(to);
    const signBefore = new RegExp(`(${SIGN}|(?<![\\p{L}])[A-Z]{3})\\s?$`, "u").exec(before);
    const signAfter = new RegExp(`^\\s?(${SIGN}|zł|Kč|kr|[A-Za-z]{3}(?![\\p{L}\\p{N}]))`, "u").exec(after);
    const currency = (signBefore && currencyOf(signBefore[1], home)) || (signAfter && currencyOf(signAfter[1], home)) || null;
    if (currency && signBefore && currencyOf(signBefore[1], home)) from -= signBefore[0].length;
    else if (currency && signAfter) to += signAfter[0].length;
    // "7up", "A4", "x2" and "10%" are not prices.
    else if (/[\p{L}]$/u.test(before) || /^(?:[\p{L}%°:]|\s?%)/u.test(after)) continue;
    const amount = parseAmount(match[0], currencyDecimals(currency ?? home), mark);
    if (amount === null || amount === 0) continue;
    const next = /^[\s,;.]*([\p{L}\p{M}&'’]+)?/u.exec(text.slice(to));
    const free = !next?.[1] || nameAt(to + next[0].length - next[1].length) || words.has(plain(next[1]));
    const score = (currency ? 4 : 0) + (/[.,]\d{1,2}$/.test(match[0]) ? 2 : 0) + (free ? 1 : 0);
    if (!best || score >= best.score) best = { from, to, amount, currency: currency ?? home, score };
  }
  return best;
}

/** Names of the months and days in the language of the page and in English, without the short ones that are also words. */
function calendarWords(lang: string): { months: Map<string, number>; days: Map<string, number> } {
  const months = new Map<string, number>();
  const days = new Map<string, number>();
  for (const one of new Set(["en", lang])) {
    for (let i = 0; i < 12; i += 1) {
      const date = new Date(Date.UTC(2026, i, 15));
      for (const month of ["long", "short"] as const) {
        const written = new Intl.DateTimeFormat(one, { month, day: "numeric", timeZone: "UTC" }).formatToParts(date).find((part) => part.type === "month")?.value;
        const word = plain(written ?? "").replace(/\.$/, "");
        if (word.length >= 3 && !/\d/.test(word)) months.set(word, i + 1);
      }
    }
    for (let i = 0; i < 7; i += 1) {
      // The fourth of January 2026 was a Sunday.
      const word = plain(new Intl.DateTimeFormat(one, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 4 + i))));
      if (word.length >= 3) days.set(word, i);
    }
  }
  return { months, days };
}

/** The year is left out when people write a date. The nearest one is meant, and rarely one far ahead. */
function nearestYear(month: number, day: number, today: string): string | null {
  const year = Number(today.slice(0, 4));
  const found = [year - 1, year, year + 1].map((y) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`).filter((one) => isDay(one) && daysBetween(today, one) <= 31);
  return found.at(-1) ?? null;
}

export function readQuick(input: string, group: Pick<Group, "members" | "currency">, options: { today: string; lang?: string }): QuickEntry {
  const { today, lang = "en" } = options;
  const words = quickWords(lang);
  const line = normalizeNumberInput(input.normalize("NFC")).replace(/\s/g, " ");
  const tokens: Token[] = [...line.matchAll(/[\p{L}\p{M}\p{N}'’.\-/$€£¥₹₩₺₴₫₪₱฿₦৳%×]+|[&+,،、→]|[^\s]/gu)].flatMap((match) => {
    // A full stop or a dash at the end of a word belongs to the sentence.
    const text = match[0].length > 1 ? match[0].replace(/[.\-/'’]+$/, "") || match[0] : match[0];
    return [{ text, plain: plain(text), from: match.index, to: match.index + text.length }];
  });

  const matches = (at: number, phrase: string) => {
    const parts = plain(phrase).split(" ");
    return parts.every((part, i) => tokens[at + i] && !tokens[at + i].used && tokens[at + i].plain === part) ? parts.length : 0;
  };
  /** How many tokens one of the phrases takes up here. The longest wins. */
  const says = (at: number, phrases: readonly string[] = []) => Math.max(0, ...phrases.map((phrase) => matches(at, phrase)));

  // Names, longest first. The first word is enough when nobody else has it.
  const first = (name: string) => plain(name).split(" ")[0];
  const names = group.members
    .flatMap((member) => {
      const whole = plain(member.name.trim());
      const short = first(member.name.trim());
      const alone = group.members.filter((other) => first(other.name.trim()) === short).length === 1;
      return [{ id: member.id, name: whole }, ...(alone && short !== whole ? [{ id: member.id, name: short }] : [])];
    })
    .filter(({ name }) => name)
    .sort((a, b) => b.name.length - a.name.length);
  const nameAt = (at: number): { id: string; length: number } | null => {
    for (const { id, name } of names) {
      const length = matches(at, name);
      if (length) return { id, length };
    }
    // Slavic names change their ending behind a preposition: "bez Toma".
    if (["pl", "ru", "uk"].includes(lang) && tokens[at] && !tokens[at].used) {
      const bent = names.filter(({ name }) => !name.includes(" ") && name.length >= 3 && tokens[at].plain.startsWith(name.replace(/[aeiouyаяоеиій]$/u, "")) && tokens[at].plain.length <= name.length + 2 && /\p{L}/u.test(tokens[at].plain));
      if (bent.length === 1 && bent[0].name.replace(/[aeiouyаяоеиій]$/u, "").length >= 3) return { id: bent[0].id, length: 1 };
    }
    return null;
  };

  const read: (QuickEntry["read"][number] & { from: number })[] = [];
  const take = (at: number, count: number, part: QuickPart | "word") => {
    for (let i = at; i < at + count; i += 1) tokens[i].used = part;
    if (part !== "word") read.push({ part, text: line.slice(tokens[at].from, tokens[at + count - 1].to), from: tokens[at].from });
  };

  // 1. The day, because it can hold a number.
  let day: string | null = null;
  const calendar = calendarWords(lang);
  for (let at = 0; at < tokens.length && !day; at += 1) {
    const numberAt = (i: number) => (tokens[i] && /^\d{1,2}(?:st|nd|rd|th|\.|er)?$/.test(tokens[i].plain) ? Number.parseInt(tokens[i].plain, 10) : 0);
    const monthAt = (i: number) => (tokens[i] && !nameAt(i) ? (calendar.months.get(tokens[i].plain) ?? 0) : 0);
    if (/^\d{4}-\d{2}-\d{2}$/.test(tokens[at].plain) && isDay(tokens[at].plain)) {
      day = tokens[at].plain;
      take(at, 1, "day");
      break;
    }
    const wordsForYesterday = says(at, words.yesterday);
    const wordsForToday = says(at, words.today);
    if (wordsForYesterday || wordsForToday) {
      day = wordsForYesterday ? addDays(today, -1) : today;
      take(at, wordsForYesterday || wordsForToday, "day");
      break;
    }
    const lead = says(at, words.on);
    const start = at + lead;
    const [d, m, step] = monthAt(start + 1) && numberAt(start) ? [numberAt(start), monthAt(start + 1), 2] : monthAt(start) && numberAt(start + 1) ? [numberAt(start + 1), monthAt(start), 2] : [0, 0, 0];
    const dated = step ? nearestYear(m, d, today) : null;
    if (dated) {
      day = dated;
      take(at, lead + step, "day");
      break;
    }
    const wanted = tokens[start] && !nameAt(start) ? calendar.days.get(tokens[start].plain) : undefined;
    const following = tokens[start + 1];
    // "Sunday roast" is a dish. A day stands alone, at the end, or behind "on".
    if (wanted !== undefined && (lead || !following || /^\d/.test(following.plain) || nameAt(start + 1))) {
      day = addDays(today, -((weekday(today) - wanted + 7) % 7));
      take(at, lead + 1, "day");
    }
  }

  let every: Every | null = null;
  for (let at = 0; at < tokens.length && !every; at += 1) {
    for (const [period, phrases] of Object.entries(words.every ?? {}) as [Every, string[]][]) {
      const length = says(at, phrases);
      if (!length) continue;
      every = period;
      take(at, length, "every");
      break;
    }
  }

  // 2. The amount.
  const keywords = new Set([...words.for, ...words.with, ...words.by, ...words.paid, ...words.and, ...words.but, ...(words.on ?? []), ...words.all, ...words.today, ...words.yesterday].map(plain));
  const money = findMoney(
    line,
    group.currency,
    (from, to) => tokens.some((token) => token.used && token.from < to && token.to > from),
    (index) => tokens.some((token, i) => token.from === index && nameAt(i) !== null),
    keywords,
  );
  if (money) {
    const at = tokens.findIndex((token) => token.to > money.from);
    const count = tokens.filter((token) => token.to > money.from && token.from < money.to).length;
    take(at, count, "amount");
  }

  // 3. People, word by word.
  const free: string[] = [];
  const payers: string[] = [];
  const listed: string[] = [];
  const left: string[] = [];
  const strangers: string[] = [];
  const weights: Record<string, number> = {};
  let everyone = false;
  let shared = false;
  let handed: "gave" | "owes" | null = null;
  /** "Ana and Tom paid": all of them, not only the first. */
  let together = false;
  let mode: "free" | "for" | "but" | "by" = "free";
  let lastName = "";
  const personFollows = (at: number) => nameAt(at) !== null || says(at, words.all) > 0;
  /** A capital letter where a name is expected: somebody who is not in the group. */
  const strangerAt = (at: number) => tokens[at] && !tokens[at].used && /^\p{Lu}[\p{L}\p{M}'’-]+$/u.test(tokens[at].text) && !/['’]s$/.test(tokens[at].text);

  for (let at = 0; at < tokens.length; ) {
    const token = tokens[at];
    if (token.used) {
      // A price or a day ends a list of names.
      mode = "free";
      at += 1;
      continue;
    }
    const name = nameAt(at);
    if (name) {
      const paidNext = says(at + name.length, words.paid);
      const factor = /^(?:x|×)(\d+(?:[.,]\d+)?)$/.exec(tokens[at + name.length]?.plain ?? "");
      const after = says(at + name.length, words.butAfter);
      if (after) {
        left.push(name.id);
        take(at, name.length + after, "people");
        at += name.length + after;
        continue;
      }
      if (mode === "for" && paidNext && listed.length) mode = "by";
      if (mode === "for") listed.push(name.id);
      else if (mode === "but") left.push(name.id);
      else if (mode === "by") payers.push(name.id);
      else free.push(name.id);
      take(at, name.length, mode === "for" || mode === "but" ? "people" : "payer");
      lastName = name.id;
      at += name.length;
      if (factor) {
        weights[name.id] = Math.round(Number(factor[1].replace(",", ".")) * 100);
        take(at, 1, "people");
        at += 1;
      }
      continue;
    }
    // "for Tom, Jo and me": the one who paid is speaking.
    const me = mode === "for" ? says(at, words.me) : 0;
    if (me) {
      shared = true;
      take(at, me, "people");
      at += me;
      continue;
    }
    const all = says(at, words.all);
    if (all && (mode === "for" || !tokens[at + all] || tokens[at + all].used || says(at + all, words.but) || (words.butAfter && nameAt(at + all)))) {
      everyone = true;
      take(at, all, "people");
      at += all;
      // "for all Ana" names the one who paid.
      mode = says(at, words.but) ? "for" : "free";
      continue;
    }
    const but = says(at, words.but);
    if (but && (nameAt(at + but) || strangerAt(at + but))) {
      mode = "but";
      take(at, but, "word");
      at += but;
      continue;
    }
    const by = says(at, words.by);
    if (by && nameAt(at + by)) {
      mode = "by";
      take(at, by, "word");
      at += by;
      continue;
    }
    const along = says(at, words.with);
    const forWhom = along || says(at, words.for);
    if (forWhom && (personFollows(at + forWhom) || says(at + forWhom, words.me) || (listed.length === 0 && strangerAt(at + forWhom) && tokens.some((_, i) => i > at && nameAt(i))))) {
      mode = "for";
      shared ||= along > 0;
      take(at, forWhom, "word");
      at += forWhom;
      continue;
    }
    const owes = says(at, words.owes);
    const gave = owes || says(at, words.gave) || (token.plain === "→" || (token.plain === "to" && lang === "en") ? 1 : 0);
    if (gave && free.length === 1 && nameAt(at + gave)) {
      handed = owes ? "owes" : "gave";
      take(at, gave, "word");
      at += gave;
      mode = "free";
      continue;
    }
    const split = says(at, words.split);
    if (split && free.length > 1 && !listed.length) {
      listed.push(...free);
      take(at, split, "word");
      at += split;
      continue;
    }
    const paid = says(at, words.paid);
    if (paid && lastName) {
      together = mode === "free" && free.length > 1;
      take(at, paid, "word");
      at += paid;
      mode = "free";
      continue;
    }
    const and = says(at, words.and);
    if (and && lastName && (nameAt(at + and) || (mode === "for" && says(at + and, words.me)) || (mode !== "free" && strangerAt(at + and)))) {
      take(at, and, "word");
      at += and;
      continue;
    }
    if (mode !== "free" && strangerAt(at)) {
      strangers.push(token.text);
      take(at, 1, "people");
      at += 1;
      continue;
    }
    mode = "free";
    at += 1;
  }

  // 4. What the names without a word before them mean.
  let kind: EntryKind = "expense";
  let to: string | null = null;
  if (handed && free.length >= 2 && !listed.length && !everyone && !left.length && !payers.length) {
    kind = "transfer";
    // Who owes 20 has got something worth 20 from the other one.
    [payers[0], to] = handed === "gave" ? [free[0], free[1]] : [free[1], free[0]];
  } else if (free.length) {
    if (together) payers.push(...free);
    else {
      // "24 Ana Tom Mira": the first one paid, and these three took part.
      const [one, ...others] = free;
      if (!payers.length) payers.push(one);
      else if (!listed.length && !everyone && !left.length) listed.push(one);
      if (others.length && !listed.length && !everyone && !left.length) listed.push(one, ...others);
    }
  }
  if (shared) listed.unshift(...payers);
  const order = group.members.map((member) => member.id);
  const named = new Set(everyone || (left.length && !listed.length) ? order : listed);
  for (const id of left) named.delete(id);
  for (const id of Object.keys(weights)) if (!left.includes(id) && (named.size || !payers.includes(id))) named.add(id);
  const weighted = Object.keys(weights).length > 0;
  const people = named.size || left.length ? order.filter((id) => named.has(id)) : weighted ? order : null;

  // 5. What is left over says what it was.
  for (let at = 0; at < tokens.length && kind === "expense"; at += 1) {
    const refund = says(at, words.refund);
    if (!refund) continue;
    kind = "income";
    // "Ana got back 40 for the deposit" is about the deposit, "refund" alone about a refund.
    if (refund > 1 && tokens.some((other, i) => !other.used && (i < at || i >= at + refund) && /\p{L}/u.test(other.plain))) take(at, refund, "word");
  }
  const small = new Set([...words.for, ...words.by, ...words.paid, ...words.and, ...(words.on ?? []), ...words.with, "→", "to", "-", ":", ";", "."].map(plain));
  const articles = new Set((words.articles ?? []).map(plain));
  let rest = tokens.map((token, i) => ({ token, i })).filter(({ token }) => !token.used);
  while (rest.length && (small.has(rest[0].token.plain) || (rest.length > 1 && articles.has(rest[0].token.plain)))) rest = rest.slice(1);
  while (rest.length && small.has(rest[rest.length - 1].token.plain)) rest = rest.slice(0, -1);
  let description = "";
  for (const { token, i } of rest) {
    const before = description && tokens[i - 1] && !tokens[i - 1].used ? line.slice(tokens[i - 1].to, token.from) : description ? " " : "";
    description += before + token.text;
  }
  description = description.replace(/\s+/g, " ").trim();
  if (description) read.push({ part: "what", text: description, from: rest[0].token.from });
  const capital = [...description][0]?.toLocaleUpperCase(lang) ?? "";

  return {
    kind,
    description: capital + [...description].slice(1).join(""),
    amount: money?.amount ?? null,
    currency: money?.currency ?? group.currency,
    payers: [...new Set(payers)],
    people: kind === "transfer" ? null : people,
    weights: weighted && kind !== "transfer" ? weights : null,
    to,
    day,
    every,
    read: read.sort((a, b) => a.from - b.from).map(({ part, text }) => ({ part, text })),
    strangers,
  };
}
