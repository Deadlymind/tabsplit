import { t } from "../../i18n";
import { CATEGORIES, guessCategory } from "./categories";
import { splitShares } from "./compute";
import { isLikelyDay } from "./dates";
import { newId } from "./ids";
import { allocate, CURRENCIES, convertMinor, currencyDecimals, isKnownCurrency, MOST_MONEY, parseAmount, parseRate, seedFromId } from "./money";
import type { Entry, Group, Member } from "./types";

/**
 * Reads lists of expenses from other apps and from spreadsheets. It guesses what each column holds, the person can
 * choose otherwise, and every line that cannot become an entry is named with its reason.
 */
export type Table = { header: string[]; rows: { line: number; cells: string[] }[] };

const SEPARATORS = [",", ";", "\t"] as const;

/** One pass over the text that respects quotes, also around line breaks. */
function cellsOf(text: string, separator: string, most = Number.POSITIVE_INFINITY): { line: number; cells: string[] }[] {
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  const endRow = () => {
    cells.push(cell);
    if (cells.some((one) => one.trim() !== "")) rows.push({ line: start, cells: cells.map((one) => one.trim()) });
    cells = [];
    cell = "";
  };
  for (let i = 0; i < text.length && rows.length < most; i += 1) {
    const sign = text[i];
    if (sign === "\n") line += 1;
    if (quoted) {
      if (sign !== '"') cell += sign;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (sign === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (sign === separator) {
      cells.push(cell);
      cell = "";
    } else if (sign === "\n" || sign === "\r") {
      if (sign === "\r" && text[i + 1] === "\n") {
        i += 1;
        line += 1;
      }
      endRow();
      start = line;
    } else cell += sign;
  }
  if (rows.length < most) endRow();
  return rows;
}

/** Null when there is no table in the text: no line with two cells, or nothing under the first one. */
export function readTable(text: string): Table | null {
  const clean = text.replace(/^\uFEFF/, "");
  let best = { separator: ",", score: 0 };
  for (const separator of SEPARATORS) {
    const widths = cellsOf(clean, separator, 12).map(({ cells }) => cells.length);
    const wide = Math.max(0, ...widths);
    // The right separator gives many lines of the same width.
    const score = wide > 1 ? wide * widths.filter((width) => width === wide).length : 0;
    if (score > best.score) best = { separator, score };
  }
  if (!best.score) return null;
  const all = cellsOf(clean, best.separator);
  // Some exports begin with a title. The header is the first line with most of the columns filled.
  const width = Math.max(...all.slice(0, 40).map(({ cells }) => cells.length));
  const at = all.findIndex(({ cells }) => cells.length >= Math.max(2, width - 1) && cells.filter(Boolean).length >= Math.min(2, width));
  const header = all[at];
  if (!header || at + 1 >= all.length) return null;
  return {
    header: Array.from({ length: width }, (_, i) => header.cells[i] ?? ""),
    rows: all.slice(at + 1).map(({ line, cells }) => ({ line, cells: Array.from({ length: width }, (_, i) => cells[i] ?? "") })),
  };
}

export type Role = "date" | "description" | "amount" | "currency" | "rate" | "category" | "payer" | "people" | "note" | "type";
export type Meaning =
  /** Everyone in the group shares every line. */
  | "all"
  /** One column holds the names of those who share. */
  | "names"
  /** One column per person with what they are owed (+) or owe (−) for the line, as Splitwise writes it. */
  | "net"
  /** One column per person with their share. */
  | "share"
  /** Two columns per person, paid and share, as TabSplit writes it. */
  | "paid-share";
export type PersonColumn = { name: string; column: number; /** The second column of "paid-share". */ share?: number };
export type Plan = {
  roles: Partial<Record<Role, number>>;
  meaning: Meaning;
  persons: PersonColumn[];
  /** Which part of "03/04/2026" is the day. */
  dayFirst: boolean;
  /** False when some date decides it, true when the person should have a look. */
  dayUnsure: boolean;
  mark: "." | ",";
  /** For lists without a column for it. */
  currency: string;
};

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Headings of other apps, in the languages they are often exported in. The own ones are added from the dictionary. */
const HEADINGS: Record<Role, { own: string; other: RegExp }> = {
  date: { own: "Date", other: /^(date|datum|day|when|fecha|data|tanggal|tarih|дата|日付|날짜|日期)\b/ },
  description: { own: "Description", other: /^(description|title|what|purpose|name|details|titel|beschreibung|zweck|libelle|titre|concepto|descripcion|descrizione|titolo|descricao|omschrijving|opis|описание|опис|aciklama)\b/ },
  amount: { own: "Amount", other: /^(amount|cost|total|price|sum|betrag|summe|kosten|montant|importe|importo|costo|valor|bedrag|kwota|сумма|сума|tutar)\b/ },
  currency: { own: "Currency", other: /^(currency|waehrung|wahrung|devise|moneda|valuta|moeda|waluta|валюта|para birimi)\b/ },
  rate: { own: "Rate to {currency}", other: /^(rate|exchange rate|kurs|wechselkurs|taux|tipo de cambio|cambio|tasso|koers|kurs wymiany|курс|kur)\b/ },
  category: { own: "Category", other: /^(category|kategorie|categorie|categoria|kategoria|категория|категорія|kategori)\b/ },
  payer: { own: "Paid by", other: /^(paid by|payer|who paid|paid|bezahlt von|zahler|paye par|payeur|pagado por|pagato da|pago por|betaald door|zaplacil|zaplacone przez|оплатил|заплатил|odeyen)\b/ },
  people: { own: "Shared between", other: /^(for|for whom|shared between|participants|split between|split with|involved|fur|fuer|teilnehmer|pour|participantes|para|per|partecipanti|voor|dla|für wen)\b/ },
  note: { own: "Note", other: /^(note|notes|comment|comments|notiz|kommentar|commentaire|nota|notas|notitie|notatka|заметка)\b/ },
  type: { own: "Type", other: /^(type|kind|art|tipo|typ|тип|tur)\b/ },
};
const ROLES = Object.keys(HEADINGS) as Role[];

/** Cells that mean the whole group and are not the name of somebody. */
const EVERYONE = /^(all|everyone|everybody|alle|tous|toutes|todos|todas|tutti|iedereen|wszyscy|все|всі|herkes|semua|mọi người)$/;

const isNumber = (cell: string) => /\d/.test(cell) && /^[^\p{L}]*(\p{L}{1,3})?[^\p{L}]*$/u.test(cell);
const signOf = (cell: string) => (/^\s*(?:[^\d(]*[-−–]|\()/.test(cell) ? -1 : 1);

/** "1.234,50" or "1,234.50": the sign before one or two last digits is the decimal one. */
function markOf(cells: string[]): "." | "," {
  let dots = 0;
  let commas = 0;
  for (const cell of cells) {
    const last = /([.,])\d{1,2}(?!\d)[^\d]*$/.exec(cell);
    if (last?.[1] === ".") dots += 1;
    if (last?.[1] === ",") commas += 1;
  }
  return commas > dots ? "," : ".";
}

type DateParts = { day: string; unsure: boolean } | null;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function readDay(cell: string, dayFirst: boolean): DateParts {
  const make = (y: string | number, m: string | number, d: string | number, unsure = false): DateParts => {
    const year = Number(y) < 100 ? 2000 + Number(y) : Number(y);
    const day = `${String(year).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return isLikelyDay(day) ? { day, unsure } : null;
  };
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(cell);
  if (iso) return make(iso[1], iso[2], iso[3]);
  const short = /^(\d{1,2})[-/. ]{1,2}(\d{1,2})[-/. ]{1,2}(\d{4}|\d{2})(?!\d)/.exec(cell);
  if (short) {
    const [, a, b, year] = short;
    if (Number(a) > 12) return make(year, b, a);
    if (Number(b) > 12) return make(year, a, b);
    return dayFirst ? make(year, b, a, a !== b) : make(year, a, b, a !== b);
  }
  const words = /(\d{1,2})\D{0,4}\s?\b(\p{L}{3})\p{L}*\.?,?\s+(\d{4})/u.exec(cell) ?? /()\b(\p{L}{3})\p{L}*\.?\s+(\d{1,2})\D{0,3},?\s+(\d{4})/u.exec(cell);
  if (words) {
    const month = MONTHS.indexOf(plain(words[2])) + 1;
    if (month) return words[1] ? make(words[3], month, words[1]) : make(words[4], month, words[3]);
  }
  return null;
}

export function guessPlan(table: Table, group: Pick<Group, "members" | "currency">): Plan {
  const roles: Partial<Record<Role, number>> = {};
  const heads = table.header.map(plain);
  const taken = new Set<number>();
  const cells = (column: number) => table.rows.map((row) => row.cells[column]).filter((cell) => cell !== "");
  const mostly = (column: number, test: (cell: string) => boolean) => {
    const filled = cells(column);
    return filled.length > 0 && filled.filter(test).length >= filled.length * 0.6;
  };
  const fits: Partial<Record<Role, (column: number) => boolean>> = {
    date: (column) => mostly(column, (cell) => readDay(cell, true) !== null || readDay(cell, false) !== null),
    amount: (column) => mostly(column, isNumber),
    currency: (column) => mostly(column, (cell) => /^[A-Za-z]{3}$|^[€£$¥]$/.test(cell)),
    rate: (column) => mostly(column, isNumber),
  };
  // The own export names each person twice. Those columns are taken first, because "Ana paid" also looks like "paid by".
  const own = (key: string, name: string) => plain(t(key, { name }));
  const pairs: PersonColumn[] = [];
  heads.forEach((head, column) => {
    for (const [paid, share] of [[" paid", " share"], [own("{name} paid", ""), own("{name} share", "")].map((words) => ` ${words.trim()}`)] as const) {
      if (!head.endsWith(paid) || head === paid.trim() || taken.has(column)) continue;
      const name = table.header[column].slice(0, head.length - paid.length).trim();
      const other = heads.indexOf(`${plain(name)}${share}`);
      if (!name || other < 0) continue;
      pairs.push({ name, column, share: other });
      taken.add(column).add(other);
    }
  });
  for (const role of ROLES) {
    const { own: key, other } = HEADINGS[role];
    const good = (column: number) => !taken.has(column) && (fits[role]?.(column) ?? true);
    const words = plain(t(key, { currency: "" }));
    let found = heads.findIndex((head, column) => good(column) && (head === words || (role === "rate" && head.startsWith(words))));
    if (found < 0) found = heads.findIndex((head, column) => good(column) && other.test(head));
    if (found < 0) continue;
    roles[role] = found;
    taken.add(found);
  }
  // Lists without headings that say anything: the first column with dates, the first with prices.
  for (const role of ["date", "amount"] as const) {
    if (roles[role] !== undefined) continue;
    const found = heads.findIndex((_, column) => !taken.has(column) && fits[role]?.(column));
    if (found >= 0) {
      roles[role] = found;
      taken.add(found);
    }
  }
  if (roles.description === undefined) {
    const found = heads.findIndex((_, column) => !taken.has(column) && mostly(column, (cell) => /\p{L}{2}/u.test(cell)));
    if (found >= 0) {
      roles.description = found;
      taken.add(found);
    }
  }

  const persons: PersonColumn[] = pairs.length
    ? pairs
    : heads.flatMap((head, column) => (!taken.has(column) && head && !/balance|total|saldo|amount|rate/.test(head) && mostly(column, isNumber) ? [{ name: table.header[column], column }] : []));
  const mark = markOf([...(roles.amount === undefined ? [] : cells(roles.amount)), ...persons.flatMap((person) => cells(person.column))]);
  const negative = persons.some((person) => cells(person.column).some((cell) => signOf(cell) < 0));
  const meaning: Meaning = pairs.length ? "paid-share" : persons.length > 1 && negative ? "net" : persons.length > 1 ? "share" : roles.people !== undefined ? "names" : "all";

  // One date with a day above twelve decides for the whole list.
  const dates = roles.date === undefined ? [] : cells(roles.date);
  const first = dates.map((cell) => /^(\d{1,2})[-/. ]{1,2}(\d{1,2})[-/. ]/.exec(cell)).filter((match) => match !== null);
  const dayAbove = first.some((match) => Number(match[1]) > 12);
  const monthAbove = first.some((match) => Number(match[2]) > 12);
  const currencies = roles.currency === undefined ? [] : cells(roles.currency).map((cell) => cell.toUpperCase()).filter(isKnownCurrency);
  return {
    roles,
    meaning,
    persons: meaning === "all" || meaning === "names" ? [] : persons,
    dayFirst: dayAbove || !monthAbove,
    dayUnsure: !dayAbove && !monthAbove && first.some((match) => match[1] !== match[2]),
    mark,
    currency: mostCommon(currencies) ?? currencyInWords(table.header.join(" ")) ?? group.currency,
  };
}

function mostCommon(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const currencyInWords = (text: string) => CURRENCIES.find(({ code }) => new RegExp(`\\b${code}\\b`).test(text))?.code ?? null;

/** Every name that stands in the list, in the order in which it appears. */
export function namesIn(table: Table, plan: Plan): string[] {
  const names = new Map<string, string>();
  const add = (name: string) => {
    if (name && !names.has(plain(name)) && !EVERYONE.test(plain(name))) names.set(plain(name), name);
  };
  for (const person of plan.persons) add(person.name);
  for (const { cells } of table.rows) {
    if (plan.meaning !== "net" && plan.meaning !== "paid-share" && plan.roles.payer !== undefined) for (const name of splitNames(cells[plan.roles.payer])) add(name);
    if (plan.meaning === "names" && plan.roles.people !== undefined) for (const name of splitNames(cells[plan.roles.people])) add(name);
  }
  return [...names.values()].slice(0, 100);
}
const splitNames = (cell: string) => cell.split(/\s*[,;/&+|]\s*|\s+(?:and|und|et|y|e|en|i|и|і|ve|dan|và)\s+/u).map((name) => name.trim().slice(0, 60)).filter(Boolean);

export type LeftReason = "total" | "day" | "amount" | "payer" | "people" | "rate" | "sum" | "nothing" | "known";
export type Left = { line: number; text: string; why: LeftReason };
export type ImportResult = { entries: Entry[]; members: Member[]; left: Left[] };

export type ImportOptions = {
  /** Which person of the group a name in the list means. Names that are missing here become new people. */
  people?: Record<string, string>;
  /** For amounts in another currency than the group's: 1 of it is so much in the group currency. */
  rates?: Record<string, number>;
  /** Add lines that look the same as an entry the group already has. */
  again?: boolean;
  now?: number;
};

/**
 * The id of an entry decides who gets the odd cents of an equal split. This looks for one that hands them out as the
 * list did, so that no balance changes. Null when the list did it in another way: then the amounts are kept.
 */
function idWithShares(shares: { id: string; share: number }[], amount: number, order: string[]): string | null {
  const split = { type: "equal" as const, members: shares.map(({ id }) => id) };
  for (let i = 0; i < 24 * shares.length; i += 1) {
    const id = newId();
    const parts = splitShares(split, amount, order, seedFromId(id));
    if (shares.every((one) => parts[one.id] === one.share)) return id;
  }
  return null;
}

const PAYMENT = /^(payment|settle ?up|transfer|zahlung|reimbursement|repayment)$/;

export function buildEntries(table: Table, plan: Plan, group: Pick<Group, "members" | "currency" | "entries">, options: ImportOptions = {}): ImportResult {
  const { people = {}, rates = {}, again = false, now = Date.now() } = options;
  const members = [...group.members];
  const ids = new Map<string, string>(group.members.map((member) => [plain(member.name), member.id]));
  for (const [name, id] of Object.entries(people)) ids.set(plain(name), id);
  const idOf = (name: string): string => {
    const key = plain(name);
    let id = ids.get(key);
    if (!id) {
      const member = { id: newId(), name: name.trim().slice(0, 60) };
      members.push(member);
      id = member.id;
      ids.set(key, id);
    }
    return id;
  };
  const cell = (cells: string[], role: Role) => (plan.roles[role] === undefined ? "" : (cells[plan.roles[role] as number] ?? ""));
  // Everyone is known before the first line is read, so that "all" means all of them.
  for (const name of namesIn(table, plan)) idOf(name);
  const everyone = members.map((member) => member.id);
  const known = new Set(group.entries.map((entry) => `${entry.date} ${entry.amount} ${entry.currency} ${plain(entry.description)}`));
  const entries: Entry[] = [];
  const left: Left[] = [];

  for (const { line, cells } of table.rows) {
    const description = cell(cells, "description").replace(/\s+/g, " ").slice(0, 200);
    const leave = (why: LeftReason) => left.push({ line, why, text: description || cells.filter(Boolean).slice(0, 3).join(", ") });
    const written = cell(cells, "amount");
    if (/^(total|total balance|sum|summe|gesamt|gesamtsaldo|solde total|saldo total)\b/.test(plain(description)) || (!written && !cell(cells, "date"))) {
      leave("total");
      continue;
    }
    const day = readDay(cell(cells, "date"), plan.dayFirst)?.day;
    if (!day) {
      leave("day");
      continue;
    }
    const sign = cell(cells, "currency").toUpperCase();
    const currency = isKnownCurrency(sign) ? sign : ({ "€": "EUR", "£": "GBP", $: "USD", "¥": "JPY" }[sign] ?? plan.currency);
    const decimals = currencyDecimals(currency);
    const read = (text: string) => {
      const amount = parseAmount(text.replace(/[-−–()]/g, ""), decimals, plan.mark);
      return amount === null ? null : signOf(text) * amount;
    };
    const total = read(written);
    if (total === null || total === 0) {
      leave("amount");
      continue;
    }
    const rate = currency === group.currency ? 1 : (parseRate(cell(cells, "rate"), plan.mark) ?? rates[currency]);
    // At a wrong rate an entry would count for nothing, or for more than can be kept.
    const counts = rate ? convertMinor(Math.abs(total), rate, decimals, currencyDecimals(group.currency)) : 0;
    if (!rate || counts === 0 || counts > MOST_MONEY) {
      leave("rate");
      continue;
    }
    const amount = Math.abs(total);
    const type = plain(cell(cells, "type"));
    const category = plain(cell(cells, "category"));
    let kind: Entry["kind"] = total < 0 || type === plain(t("Income / refund")) || type === "income / refund" || type === "income" ? "income" : "expense";
    let payers: Entry["payers"] = [];
    let split: Entry["split"] | null = null;
    let id: string | null = null;

    if (plan.meaning === "net" || plan.meaning === "paid-share") {
      let nets: { id: string; paid: number; share: number }[];
      if (plan.meaning === "paid-share") {
        nets = plan.persons.map((person) => ({ id: idOf(person.name), paid: Math.abs(read(cells[person.column]) ?? 0), share: Math.abs(read(cells[person.share ?? -1] ?? "") ?? 0) }));
        // The two columns are in the group currency, the amount may not be: they serve as proportions.
        const scaled = (key: "paid" | "share") => allocate(amount, nets.map((one) => one[key]));
        if (nets.every((one) => one.paid === 0) || nets.every((one) => one.share === 0)) {
          leave("people");
          continue;
        }
        const [paid, share] = [scaled("paid"), scaled("share")];
        nets = nets.map((one, i) => ({ id: one.id, paid: paid[i], share: share[i] }));
      } else {
        const values = plan.persons.map((person) => ({ id: idOf(person.name), net: read(cells[person.column]) ?? 0 }));
        const sum = values.reduce((all, { net }) => all + net, 0);
        const owed = values.filter(({ net }) => net > 0);
        const debt = values.filter(({ net }) => net < 0).reduce((all, { net }) => all - net, 0);
        if (!owed.length) {
          leave(debt ? "sum" : "nothing");
          continue;
        }
        // Rounding of a cent for each person is usual. More than that is another kind of column.
        if (Math.abs(sum) > values.length || debt > amount) {
          leave("sum");
          continue;
        }
        // Who is owed has paid. When several have, the list does not say what each of them had: the rest is
        // shared equally between them, and every balance stays exactly as it was.
        const own = allocate(amount - debt, owed.map(() => 1));
        const lent = allocate(debt, owed.map(({ net }) => net));
        nets = values.map(({ id, net }) => {
          const i = owed.findIndex((one) => one.id === id);
          return i >= 0 ? { id, paid: own[i] + lent[i], share: own[i] } : { id, paid: 0, share: -net };
        });
      }
      payers = nets.filter(({ paid }) => paid > 0).map(({ id, paid }) => ({ memberId: id, amount: paid }));
      const shares = nets.filter(({ share }) => share > 0);
      const equal = shares.length > 0 && Math.max(...shares.map(({ share }) => share)) - Math.min(...shares.map(({ share }) => share)) <= 1;
      const repaid = PAYMENT.test(category) || type === "transfer" || type === plain(t("Transfer"));
      if (repaid && payers.length === 1 && shares.length === 1) kind = "transfer";
      if (equal && kind !== "transfer") id = idWithShares(shares, amount, members.map((member) => member.id));
      split = id ? { type: "equal", members: shares.map((one) => one.id) } : { type: "exact", amounts: Object.fromEntries(shares.map((one) => [one.id, one.share])) };
    } else {
      const names = splitNames(cell(cells, "payer"));
      if (!names.length) {
        leave("payer");
        continue;
      }
      const paid = allocate(amount, names.map(() => 1));
      payers = names.map((name, i) => ({ memberId: idOf(name), amount: paid[i] })).filter((payer) => payer.amount > 0);
      if (plan.meaning === "share") {
        const shares = plan.persons.map((person) => ({ id: idOf(person.name), share: Math.abs(read(cells[person.column]) ?? 0) })).filter(({ share }) => share > 0);
        const sum = shares.reduce((all, { share }) => all + share, 0);
        if (!shares.length || Math.abs(sum - amount) > shares.length) {
          leave(shares.length ? "sum" : "people");
          continue;
        }
        const exact = allocate(amount, shares.map(({ share }) => share));
        split = { type: "exact", amounts: Object.fromEntries(shares.map(({ id }, i) => [id, exact[i]])) };
      } else {
        const listed = plan.meaning === "names" ? splitNames(cell(cells, "people")) : [];
        const all = !listed.length || listed.some((name) => EVERYONE.test(plain(name)));
        split = { type: "equal", members: all ? everyone : [...new Set(listed.map(idOf))] };
      }
      if (PAYMENT.test(category) || PAYMENT.test(type)) {
        const to = split.type === "equal" ? split.members : Object.keys(split.amounts);
        if (payers.length === 1 && to.length === 1 && to[0] !== payers[0].memberId) {
          kind = "transfer";
          split = { type: "exact", amounts: { [to[0]]: amount } };
        }
      }
    }
    if (!again && known.has(`${day} ${amount} ${currency} ${plain(description)}`)) {
      leave("known");
      continue;
    }
    const note = cell(cells, "note").slice(0, 500);
    const time = now + entries.length;
    entries.push({
      id: id ?? newId(),
      kind,
      description: description || t(kind === "transfer" ? "Repayment" : kind === "income" ? "Refund" : "Expense"),
      amount,
      currency,
      rate,
      date: day,
      category: kind === "transfer" ? "other" : categoryFor(category, description),
      payers,
      split,
      ...(note ? { note } : {}),
      createdAt: time,
      updatedAt: time,
    });
  }
  return { entries, members, left };
}

/** The own names first, then a guess from the words of the other app: "Dining out", "Electricity". */
function categoryFor(category: string, description: string): string {
  const own = CATEGORIES.find((one) => plain(one.label) === category || plain(t(one.label)) === category || one.id === category);
  if (own) return own.id;
  const guess = category ? guessCategory(category) : "other";
  return guess === "other" ? guessCategory(description) : guess;
}

/** The currencies that need a rate: the list has none for them, and the group is kept in another one. */
export function foreignCurrencies(table: Table, plan: Plan, home: string): string[] {
  const { currency: column, rate } = plan.roles;
  const found = new Set<string>();
  for (const { cells } of table.rows) {
    const code = column === undefined ? "" : cells[column].toUpperCase();
    const currency = isKnownCurrency(code) ? code : plan.currency;
    if (currency !== home && (rate === undefined || parseRate(cells[rate], plan.mark) === null)) found.add(currency);
  }
  return [...found];
}
