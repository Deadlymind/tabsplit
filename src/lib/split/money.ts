import { locale as selectedLocale } from "../../i18n";

/**
 * Money helpers. Every amount in TabSplit is an integer number of minor units
 * (cents for USD, whole yen for JPY, fils for KWD), so sums never drift.
 */

/** The largest amount. Everything that is saved keeps to it, because a group with more could not be read again. */
export const MOST_MONEY = 1e13;

export type CurrencyInfo = { code: string; name: string; decimals: number };

export const CURRENCIES: CurrencyInfo[] = [
  { code: "USD", name: "US dollar", decimals: 2 },
  { code: "EUR", name: "Euro", decimals: 2 },
  { code: "GBP", name: "British pound", decimals: 2 },
  { code: "AED", name: "UAE dirham", decimals: 2 },
  { code: "ARS", name: "Argentine peso", decimals: 2 },
  { code: "AUD", name: "Australian dollar", decimals: 2 },
  { code: "BDT", name: "Bangladeshi taka", decimals: 2 },
  { code: "BHD", name: "Bahraini dinar", decimals: 3 },
  { code: "BRL", name: "Brazilian real", decimals: 2 },
  { code: "CAD", name: "Canadian dollar", decimals: 2 },
  { code: "CHF", name: "Swiss franc", decimals: 2 },
  { code: "CLP", name: "Chilean peso", decimals: 0 },
  { code: "CNY", name: "Chinese yuan", decimals: 2 },
  { code: "COP", name: "Colombian peso", decimals: 2 },
  { code: "CZK", name: "Czech koruna", decimals: 2 },
  { code: "DKK", name: "Danish krone", decimals: 2 },
  { code: "DZD", name: "Algerian dinar", decimals: 2 },
  { code: "EGP", name: "Egyptian pound", decimals: 2 },
  { code: "HKD", name: "Hong Kong dollar", decimals: 2 },
  { code: "HUF", name: "Hungarian forint", decimals: 2 },
  { code: "IDR", name: "Indonesian rupiah", decimals: 2 },
  { code: "ILS", name: "Israeli shekel", decimals: 2 },
  { code: "INR", name: "Indian rupee", decimals: 2 },
  { code: "ISK", name: "Icelandic króna", decimals: 0 },
  { code: "JOD", name: "Jordanian dinar", decimals: 3 },
  { code: "JPY", name: "Japanese yen", decimals: 0 },
  { code: "KES", name: "Kenyan shilling", decimals: 2 },
  { code: "KRW", name: "South Korean won", decimals: 0 },
  { code: "KWD", name: "Kuwaiti dinar", decimals: 3 },
  { code: "MAD", name: "Moroccan dirham", decimals: 2 },
  { code: "MXN", name: "Mexican peso", decimals: 2 },
  { code: "MYR", name: "Malaysian ringgit", decimals: 2 },
  { code: "NGN", name: "Nigerian naira", decimals: 2 },
  { code: "NOK", name: "Norwegian krone", decimals: 2 },
  { code: "NZD", name: "New Zealand dollar", decimals: 2 },
  { code: "OMR", name: "Omani rial", decimals: 3 },
  { code: "PEN", name: "Peruvian sol", decimals: 2 },
  { code: "PHP", name: "Philippine peso", decimals: 2 },
  { code: "PKR", name: "Pakistani rupee", decimals: 2 },
  { code: "PLN", name: "Polish złoty", decimals: 2 },
  { code: "QAR", name: "Qatari riyal", decimals: 2 },
  { code: "RON", name: "Romanian leu", decimals: 2 },
  { code: "SAR", name: "Saudi riyal", decimals: 2 },
  { code: "SEK", name: "Swedish krona", decimals: 2 },
  { code: "SGD", name: "Singapore dollar", decimals: 2 },
  { code: "THB", name: "Thai baht", decimals: 2 },
  { code: "TND", name: "Tunisian dinar", decimals: 3 },
  { code: "TRY", name: "Turkish lira", decimals: 2 },
  { code: "TWD", name: "New Taiwan dollar", decimals: 2 },
  { code: "UAH", name: "Ukrainian hryvnia", decimals: 2 },
  { code: "VND", name: "Vietnamese dong", decimals: 0 },
  { code: "ZAR", name: "South African rand", decimals: 2 },
];

const DECIMALS = new Map(CURRENCIES.map((c) => [c.code, c.decimals]));

export function isKnownCurrency(code: string): boolean {
  return DECIMALS.has(code);
}

/** Number of minor-unit digits for a currency code (2 when unknown). */
export function currencyDecimals(code: string): number {
  return DECIMALS.get(code) ?? 2;
}

/** Convert localized digits at the input boundary. Stored amounts are still integers. */
export function normalizeNumberInput(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[\u0966-\u096f]/g, (c) => String(c.charCodeAt(0) - 0x966))
    .replace(/[\u09e6-\u09ef]/g, (c) => String(c.charCodeAt(0) - 0x9e6))
    .replace(/[\uff10-\uff19]/g, (c) => String(c.charCodeAt(0) - 0xff10))
    .replace(/[\u066b\uff0e]/g, ".")
    .replace(/[\u066c\uff0c]/g, ",");
}

const marks = new Map<string, "." | ",">();
/** The sign that stands before the cents in the chosen language. */
export function decimalMark(lang = selectedLocale()): "." | "," {
  let mark = marks.get(lang);
  if (!mark) {
    const sign = new Intl.NumberFormat(lang).formatToParts(1.5).find((part) => part.type === "decimal")?.value;
    mark = sign === "," ? "," : ".";
    marks.set(lang, mark);
  }
  return mark;
}

type Written = { whole: string; frac: string };

/**
 * Takes a written number apart into the digits before and after the decimal sign, or gives null when it is not one
 * number. A single sign with three digits behind it can mean two things: "1.234" is a little more than one in English
 * and more than a thousand in German. The language of the page decides, also where a currency has three places: "1,200"
 * dinars are a rent in English, and this app writes them like that too.
 */
function readNumber(input: string, decimals: number, mark: "." | ","): Written | null {
  let s = normalizeNumberInput(input);
  // "20+15" or "1e3" is not one number: refuse it rather than glue the digits together.
  if (/\d[^\d.,\s'\u2019]+\d/.test(s)) return null;
  s = s
    // The dot of an abbreviation ("Rs. 500", "12.50 kr.") is not a decimal point.
    .replace(/(\p{L})[.,]+/gu, "$1")
    .replace(/(^|[^\d.,])[.,]+(?!\d)/g, "$1")
    .replace(/[^0-9.,-]/g, "");
  if (s === "" || s.includes("-")) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let decimalAt = -1;
  if (lastDot >= 0 && lastComma >= 0) {
    decimalAt = Math.max(lastDot, lastComma);
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sign = lastDot >= 0 ? "." : ",";
    const last = Math.max(lastDot, lastComma);
    const single = s.indexOf(sign) === last;
    // "0.125" and ".125" start with nothing: no thousands there.
    const three = s.length - last - 1 === 3 && /^[1-9]\d{0,2}[.,]/.test(s);
    // In a currency without decimals, "150.000" can only be one hundred and fifty thousand.
    const grouped = three && (decimals === 0 || sign !== mark);
    if (single && !grouped) decimalAt = last;
  }
  const whole = (decimalAt >= 0 ? s.slice(0, decimalAt) : s).replace(/[.,]/g, "");
  const frac = (decimalAt >= 0 ? s.slice(decimalAt + 1) : "").replace(/[.,]/g, "");
  return /^\d+$/.test(whole + frac) ? { whole, frac } : null;
}

/**
 * Reads what a person typed ("12.50", "12,5", "1,234.56", "1.234,56", "€ 40")
 * into minor units. Returns null when it is not a non-negative number.
 * Extra decimal places are rounded half up.
 */
export function parseAmount(input: string, decimals: number, mark = decimalMark()): number | null {
  const written = readNumber(input, decimals, mark);
  if (!written) return null;
  const { whole, frac } = written;
  // Thirteen digits in all, decimals included: a larger amount is saved but refused when the group is loaded
  // again, and the whole group then disappears.
  if (whole.length + decimals > 13) return null;
  const kept = (frac + "0".repeat(decimals)).slice(0, decimals);
  let minor = Number((whole || "0") + kept);
  if (frac.length > decimals && frac.charCodeAt(decimals) >= 53 /* "5" */) minor += 1;
  return Number.isSafeInteger(minor) ? minor : null;
}

/** True when more decimals were typed than the currency has, so that the amount was rounded: "1.234" euros. */
export function wasRounded(input: string, decimals: number, mark = decimalMark()): boolean {
  const written = readNumber(input, decimals, mark);
  return written !== null && /[1-9]/.test(written.frac.slice(decimals));
}

/** Reads an exchange rate such as "1.17", "1,17" or "17 500". Null when it is not a number above zero. */
export function parseRate(input: string, mark = decimalMark()): number | null {
  const written = readNumber(input, 8, mark);
  if (!written) return null;
  const rate = Number(`${written.whole || "0"}.${written.frac || "0"}`);
  return Number.isFinite(rate) && rate > 0 && rate <= 1e9 ? rate : null;
}

/** An amount as it is written into a field: with the decimal sign of the language and without thousands. */
export function toFieldText(minor: number, decimals: number, mark = decimalMark()): string {
  return toDecimalString(minor, decimals).replace(".", mark);
}

/** Plain decimal string for a minor-unit amount: 1250 → "12.50". Used in inputs and exports. */
export function toDecimalString(minor: number, decimals: number): string {
  const sign = minor < 0 ? "-" : "";
  const digits = String(Math.abs(Math.round(minor))).padStart(decimals + 1, "0");
  if (decimals === 0) return sign + digits;
  return `${sign}${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}

/** Minor units as a floating point number of major units, for spreadsheets and charts. */
export function toMajor(minor: number, decimals: number): number {
  return Number(toDecimalString(minor, decimals));
}

/** The same figures in another currency: 1500.00 in dollars stays 1500 in yen, though yen have no cents. */
export function sameFigures(minor: number, from: string, to: string): number {
  const shift = currencyDecimals(to) - currencyDecimals(from);
  return shift >= 0 ? minor * 10 ** shift : Math.round(minor / 10 ** -shift);
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Localised currency string: 1250, "EUR" → "€12.50". */
function formatterFor(currency: string, locale: string | undefined, sign = false): Intl.NumberFormat {
  const decimals = currencyDecimals(currency);
  const key = `${locale ?? ""}|${currency}|${sign}`;
  const signDisplay = sign ? "exceptZero" : "auto";
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        signDisplay,
      });
    } catch {
      f = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals, signDisplay });
    }
    formatters.set(key, f);
  }
  return f;
}

const isSign = (part: Intl.NumberFormatPart | undefined) => part?.type === "minusSign" || part?.type === "plusSign";

function partsOf(minor: number, currency: string, locale: string | undefined, sign = false): Intl.NumberFormatPart[] {
  const parts = formatterFor(currency, locale, sign).formatToParts(toMajor(minor, currencyDecimals(currency)));
  // A true minus instead of a hyphen, as wide as the plus.
  return parts.map((part) => (part.type === "minusSign" ? { ...part, value: part.value.replace("-", "−") } : part));
}

const withoutCurrency = (parts: Intl.NumberFormatPart[]): Intl.NumberFormatPart[] =>
  parts.flatMap((part, i) => {
    if (part.type === "currency") return [];
    if (part.type !== "literal") return [part];
    // The blanks go with it. A mark for the direction of writing holds the sign in its place.
    return isSign(parts[i + 1]) ? [{ ...part, value: part.value.replace(/\s/gu, "") }] : [];
  });
/** For a place with little room: a currency of more than one letter, such as KWD or CA$, is left out. */
const withoutLongCurrency = (parts: Intl.NumberFormatPart[]) => ((parts.find((part) => part.type === "currency")?.value.length ?? 0) < 2 ? parts : withoutCurrency(parts));
const written = (parts: Intl.NumberFormatPart[]) => parts.map(({ value }) => value).join("");

export const formatMoney = (minor: number, currency: string, locale = selectedLocale()): string => written(partsOf(minor, currency, locale));
export const shortMoney = (minor: number, currency: string, locale = selectedLocale()): string => written(withoutLongCurrency(partsOf(minor, currency, locale)));

/** The figures alone, for a table that names its currency once. */
export const plainMoney = (minor: number, currency: string, { sign = false, locale = selectedLocale() }: { sign?: boolean; locale?: string } = {}): string => written(withoutCurrency(partsOf(minor, currency, locale, sign)));

/** With a plus or a minus, in the place where the language puts it. */
export function signedMoney(minor: number, currency: string, { short = false, locale = selectedLocale() }: { short?: boolean; locale?: string } = {}): string {
  const parts = partsOf(minor, currency, locale, true);
  return written(short ? withoutLongCurrency(parts) : parts);
}

/**
 * Splits `total` minor units in proportion to `weights` so that the parts always
 * add up to exactly `total`.
 *
 * The rule (largest remainder, with a rotating tie-break):
 *  1. Everyone's exact share is rounded down to a whole minor unit.
 *  2. The units left over are handed out one each, first to whoever lost the
 *     largest fraction to rounding.
 *  3. When fractions are tied (always the case in an equal split) the extra units
 *     go round the table starting at position `rotate`. Callers derive `rotate`
 *     from the expense, so the same person is not the one paying the odd cent
 *     every time, yet recalculating always gives the same answer.
 *
 * Weights must be non-negative; entries with weight 0 get nothing. If every
 * weight is 0 the total is split equally.
 */
export function allocate(total: number, weights: number[], rotate = 0): number[] {
  const n = weights.length;
  if (n === 0) return [];
  if (!Number.isSafeInteger(total)) throw new Error("allocate: total must be an integer");
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  let w = weights.map((x) => (Number.isFinite(x) && x > 0 ? BigInt(Math.round(x)) : BigInt(0)));
  let sum = w.reduce((a, b) => a + b, BigInt(0));
  if (sum === BigInt(0)) {
    w = w.map(() => BigInt(1));
    sum = BigInt(n);
  }
  const T = BigInt(abs);
  const base: number[] = [];
  const rem: bigint[] = [];
  let given = 0;
  for (let i = 0; i < n; i++) {
    const exact = T * w[i];
    const q = Number(exact / sum);
    base.push(q);
    rem.push(exact % sum);
    given += q;
  }
  const left = abs - given;
  if (left > 0) {
    const start = ((rotate % n) + n) % n;
    const order = [...Array(n).keys()]
      .filter((i) => rem[i] > BigInt(0))
      .sort((a, b) => {
        if (rem[a] !== rem[b]) return rem[a] > rem[b] ? -1 : 1;
        return ((a - start + n) % n) - ((b - start + n) % n);
      });
    for (let k = 0; k < left; k++) base[order[k]] += 1;
  }
  return sign === 1 ? base : base.map((x) => (x === 0 ? 0 : -x));
}

/** Stable small integer from an id, used to rotate who receives leftover cents. */
export function seedFromId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 9973;
}

const RATE_SCALE = 100_000_000; // exchange rates are honoured to 8 decimal places

/**
 * Converts an amount to another currency at `rate` (1 unit of the source currency =
 * `rate` units of the target), rounding half up to a whole target minor unit.
 */
export function convertMinor(amount: number, rate: number, fromDecimals: number, toDecimals: number): number {
  // A rate this large is a typing slip, and its product would not be a safe integer.
  if (!Number.isFinite(rate) || rate <= 0 || rate > 1e9) return 0;
  const scaled = BigInt(Math.round(rate * RATE_SCALE));
  const num = BigInt(amount) * scaled * BigInt(10) ** BigInt(toDecimals);
  const den = BigInt(RATE_SCALE) * BigInt(10) ** BigInt(fromDecimals);
  const out = Number((num * BigInt(2) + den) / (den * BigInt(2)));
  return Number.isSafeInteger(out) ? out : 0;
}
