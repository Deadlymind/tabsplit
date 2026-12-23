import { addDays, weekday } from "./dates";
import { normalizeNumberInput } from "./money";
import { calendarWords, dateInFigures, nearestYear } from "./quick-day";
import { findMoney } from "./quick-money";
import { plain, quickWords } from "./quick-words";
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
  /**
   * Whether the one who paid takes part, when that was said and nobody is named as the payer: "pizza 24 with Tom",
   * "for me", "for all but me". Null when the line does not say.
   */
  payerToo: boolean | null;
  /** "Tom x2", in hundredths of a share. Everybody else has one share. */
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
  /** The places of the words of a phrase, also with the price between them: "got 40 back". */
  const apart = (at: number, phrase: string): number[] => {
    const places: number[] = [];
    let i = at;
    for (const part of plain(phrase).split(" ")) {
      while (places.length && tokens[i]?.used === "amount") i += 1;
      if (!tokens[i] || tokens[i].used || tokens[i].plain !== part) return [];
      places.push(i);
      i += 1;
    }
    return places;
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

  const keywords = new Set([...words.for, ...words.with, ...words.by, ...words.paid, ...words.and, ...words.but, ...(words.on ?? []), ...words.all, ...words.today, ...words.yesterday].map(plain));
  const moneyBeside = (other?: Token) =>
    findMoney(line, group.currency, {
      taken: (from, to) => tokens.some((token) => (token.used || token === other) && token.from < to && token.to > from),
      nameAt: (index) => tokens.some((token, i) => token.from === index && nameAt(i) !== null),
      known: (word) => keywords.has(plain(word)),
    });

  // 1. The day, because it can hold a number.
  let day: string | null = null;
  const calendar = calendarWords(lang);
  for (let at = 0; at < tokens.length && !day; at += 1) {
    const numberAt = (i: number) => (tokens[i] && /^\d{1,2}(?:st|nd|rd|th|\.|er)?$/.test(tokens[i].plain) ? Number.parseInt(tokens[i].plain, 10) : 0);
    const monthAt = (i: number) => (tokens[i] && !nameAt(i) ? (calendar.months.get(tokens[i].plain) ?? 0) : 0);
    const wordsForYesterday = says(at, words.yesterday);
    const wordsForToday = says(at, words.today);
    if (wordsForYesterday || wordsForToday) {
      day = wordsForYesterday ? addDays(today, -1) : today;
      take(at, wordsForYesterday || wordsForToday, "day");
      break;
    }
    const lead = says(at, words.on);
    const start = at + lead;
    const figures = tokens[start] ? dateInFigures(tokens[start].plain, line[tokens[start].to] === ".", today, lang) : null;
    // What can be a price as well is a date only beside another price: "dinner 45 Mira 24.12."
    if (figures && (figures.sure || (moneyBeside(tokens[start])?.score ?? 0) >= 1)) {
      day = figures.day;
      take(at, lead + 1, "day");
      break;
    }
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
  const money = moneyBeside();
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
  let without = false;
  let handed: "gave" | "owes" | null = null;
  /** "Ana and Tom paid": all of them, not only the first. */
  let together = false;
  /** "Ana, Tom and Jo split": the same names say who paid and who it is for. */
  let among = false;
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
      // "Tom x2", also with a space.
      const spaced = /^[x×]$/.test(tokens[at + name.length]?.plain ?? "") ? 1 : 0;
      const factor = /^[x×]?(\d+(?:[.,]\d+)?)$/.exec((spaced || /^[x×]/.test(tokens[at + name.length]?.plain ?? "")) ? (tokens[at + name.length + spaced]?.plain ?? "") : "");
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
        take(at, 1 + spaced, "people");
        at += 1 + spaced;
      }
      continue;
    }
    // "for Tom, Jo and me": the one who paid is speaking.
    const me = mode === "for" || mode === "but" ? says(at, words.me) : 0;
    if (me) {
      if (mode === "for") shared = true;
      else without = true;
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
    if (but && (nameAt(at + but) || strangerAt(at + but) || says(at + but, words.me))) {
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
      among = true;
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
    if (and && lastName && (nameAt(at + and) || (mode !== "free" && says(at + and, words.me)) || (mode !== "free" && strangerAt(at + and)))) {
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
    const told = !among && (listed.length > 0 || everyone || left.length > 0);
    // "24 by Ana, Tom for Mira": he is no payer, so he takes part. Nobody who is named may be left out without a word.
    if (payers.length && !together) listed.push(...(told && !listed.length ? [] : free));
    // "24 Ana and Tom for Mira and Jo": who it is for has been said, so these paid.
    else if (together || told) payers.push(...free);
    else {
      // "24 Ana Tom Mira": the first one paid, and these three took part.
      payers.push(free[0]);
      if (free.length > 1) listed.push(...free);
    }
  }
  // A minus in front of the amount is how this app writes money that came back.
  if (money?.minus && kind === "expense") kind = "income";
  if (shared) listed.unshift(...payers);
  if (without) left.push(...payers);
  const order = group.members.map((member) => member.id);
  const named = new Set(everyone || (left.length && !listed.length) ? order : listed);
  for (const id of left) named.delete(id);
  for (const id of Object.keys(weights)) if (!left.includes(id) && (named.size || !payers.includes(id))) named.add(id);
  const weighted = Object.keys(weights).length > 0;
  const people = named.size || left.length ? order.filter((id) => named.has(id)) : weighted ? order : null;

  // 5. What is left over says what it was.
  for (let at = 0; at < tokens.length && kind === "expense"; at += 1) {
    const refund = words.refund.map((phrase) => apart(at, phrase)).sort((a, b) => b.length - a.length)[0] ?? [];
    if (!refund.length) continue;
    kind = "income";
    // "Ana got back 40 for the deposit" is about the deposit, "refund" alone about a refund.
    if (refund.length > 1 && tokens.some((other, i) => !other.used && !refund.includes(i) && /\p{L}/u.test(other.plain))) for (const i of refund) take(i, 1, "word");
  }
  const small = new Set([...words.for, ...words.by, ...words.paid, ...words.and, ...(words.on ?? []), ...words.with, "→", "to", "-", ":", ";", ".", ...(kind === "transfer" ? ["back"] : [])].map(plain));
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
    payerToo: kind === "transfer" || payers.length || !(shared || without) ? null : !without,
    weights: weighted && kind !== "transfer" ? weights : null,
    to,
    day,
    every,
    read: read.sort((a, b) => a.from - b.from).map(({ part, text }) => ({ part, text })),
    strangers,
  };
}
