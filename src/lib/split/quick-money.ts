import { CURRENCIES, currencyDecimals, decimalMark, MOST_MONEY, parseAmount, parseRate } from "./money";
import { plain } from "./quick-words";

/** Signs and words for money, and the currencies that go by them. The first one is meant, unless the group has another. */
const SPOKEN: readonly [codes: string, words: string][] = [
  ["USD CAD AUD NZD SGD HKD TWD MXN ARS CLP COP", "$"],
  ["USD CAD AUD NZD SGD HKD TWD", "dollar dollars bucks dolar dolares dollari dolarów доллар долларов доларів دولار ڈالر डॉलर ডলার ドル 달러"],
  ["USD", "us$ 美元"],
  ["AUD", "a$ au$"],
  ["CAD", "c$ ca$"],
  ["NZD", "nz$"],
  ["SGD", "s$"],
  ["HKD", "hk$"],
  ["TWD", "nt$"],
  ["MXN", "mx$"],
  ["MXN ARS CLP COP PHP", "peso pesos"],
  ["BRL", "r$ reais"],
  ["EUR", "€ euro euros евро євро يورو یورو यूरो ইউরো ユーロ 유로 欧元"],
  ["GBP EGP", "£ pound pounds quid pfund sterline libra libras livre livres pond funtów фунтов фунтів ポンド 파운드 英镑"],
  ["EGP", "جنيه"],
  ["CHF", "fr franc francs franken franchi francos franków"],
  ["JPY CNY", "¥"],
  ["JPY", "yen yens yenes иен єн 円 엔 日元"],
  ["CNY TWD HKD", "yuan 元 块"],
  ["KRW", "₩ 원"],
  ["INR PKR", "₹ rs rupee rupees रुपये रुपए روپے"],
  ["BDT", "৳ taka টাকা"],
  ["SEK NOK DKK ISK", "kr kronor kroner kronen"],
  ["PLN", "zł zl zloty zlotys złoty złote złotych"],
  ["CZK", "kč koruna korun"],
  ["HUF", "forint"],
  ["RON", "lei"],
  ["UAH", "₴ грн гривня гривні гривень"],
  ["TRY", "₺ tl lira"],
  ["ILS", "₪ shekel shekels"],
  ["AED MAD", "dirham dirhams درهم"],
  ["SAR QAR OMR", "riyal riyals ريال"],
  ["KWD BHD JOD TND DZD", "dinar dinars دينار"],
  ["IDR", "rp rupiah"],
  ["MYR", "rm ringgit"],
  ["THB", "฿ baht"],
  ["VND", "₫ đ đồng"],
  ["PHP", "₱"],
  ["NGN", "₦ naira"],
  ["ZAR", "rand"],
];
const MEANS = new Map(SPOKEN.flatMap(([codes, words]) => words.split(" ").map((word) => [plain(word), codes.split(" ")] as const)));
const CODES = new Set(CURRENCIES.map((currency) => currency.code));
/** These are also weights, books and edges: "beef 2 pounds 12 Ana". Any other price in the line comes first. */
const LOOSE = new Set("pound pounds pond libra libras livre livres rand mad cop try pen".split(" "));

function currencyOf(word: string, home: string): string | null {
  const codes = MEANS.get(plain(word));
  // "Fr." is also a Friday, so it needs a group that counts in francs.
  if (codes) return codes.includes(home) ? home : plain(word) === "fr" ? null : codes[0];
  return CODES.has(word.toUpperCase()) ? word.toUpperCase() : null;
}

const SIGNS = "€£¥₹₩₺₴₫₪₱฿₦৳$";
const NUMBER = String.raw`\d+(?:[.,'’\u00a0\u202f]\d+)*`;
/** One number, or a small sum with it: "4 x 12.50", "12 + 8.50", "2 x €4". */
const PRICE = new RegExp(`${NUMBER}(?:(?: ?[${SIGNS}])? *[x×*+] *(?:[${SIGNS}] ?)?${NUMBER})*`, "giu");
const SIGN = new RegExp(`[${SIGNS}]`, "u");
/** A minus belongs to the number behind it. One with a blank on both sides is a dash: "pizza - 24". */
const MINUS = new RegExp(`(^|[\\s${SIGNS}])[-−–]$`, "u");
/** In front of a number stand signs, codes and short forms. "Euro 2028" is a tournament. */
const BEFORE = new RegExp(String.raw`(?<![\p{L}\p{N}])((?:\p{L}{1,2})?\$|[${SIGNS}]|[A-Z]{3}|rs|rp|tl|rm|kr|fr)\.? ?$|([${SIGNS}]) ?$`, "iu");
const AFTER = new RegExp(String.raw`^ ?([${SIGNS}]|[\p{L}\p{M}]+)(?![\p{L}\p{N}])`, "u");

/** Works out "4 x 12.50 + 3". A number alone keeps every digit it was written with. */
function worth(text: string, currency: string): number | null {
  const mark = decimalMark();
  const decimals = currencyDecimals(currency);
  if (!/[x×*+]/i.test(text)) return parseAmount(text, decimals, mark);
  const sum = text.split("+").reduce((all, part) => all + part.split(/[x×*]/i).reduce((product, one) => product * (parseRate(one, mark) ?? Number.NaN), 1), 0);
  // The small addition brings 115.49999999999999 back to the half cent that was meant.
  const minor = Math.round(sum * 10 ** decimals + 1e-6);
  return minor <= MOST_MONEY ? minor : null;
}

/** With a currency, with cents or at the end of its words a number scores: it is not only one that counts something. */
export type Money = {
  from: number;
  to: number;
  amount: number;
  currency: string;
  score: number;
  /** "deposit -30": money that came back. */
  minus: boolean;
};
type Around = {
  /** Whether something else was already read there. */
  taken: (from: number, to: number) => boolean;
  nameAt: (index: number) => boolean;
  /** Whether a word has a meaning of its own, such as "for". */
  known: (word: string) => boolean;
};

/** Finds the number that is the price: the one with a currency, else the one that is not counting anything. */
export function findMoney(line: string, home: string, { taken, nameAt, known }: Around): Money | null {
  let best: Money | null = null;
  // Thousands with a space, as they are written in French, Polish or Russian: "1 200 Ana".
  const text = decimalMark() === "," ? line.replace(/(\d) (?=\d{3}(?!\d))/g, "$1\u00a0") : line;
  for (const match of text.matchAll(PRICE)) {
    let from = match.index;
    let to = from + match[0].length;
    if (taken(from, to)) continue;
    const inFront = MINUS.test(text.slice(0, from));
    if (inFront) from -= 1;
    const before = text.slice(0, from);
    const after = text.slice(to);
    const ahead = BEFORE.exec(before);
    const behind = AFTER.exec(after);
    const inside = SIGN.exec(match[0])?.[0];
    const front = ahead?.[1] ?? ahead?.[2] ?? "";
    // Three letters in front are only a currency in capitals: "pen 3" is a pen.
    const lead = front && (front.length !== 3 || !/^[a-z]+$/i.test(front) || front === front.toUpperCase()) ? currencyOf(front, home) : null;
    const tail = behind && !nameAt(to + behind[0].length - behind[1].length) ? currencyOf(behind[1], home) : null;
    const currency = lead ?? (inside ? currencyOf(inside, home) : null) ?? tail;
    const loose = lead ? LOOSE.has(front) : !inside && tail !== null && LOOSE.has(behind?.[1] ?? "");
    if (lead && ahead) from -= ahead[0].length;
    else if (tail && behind) to += behind[0].length;
    // "7up", "A4", "10%" and the 2 of "Tom x 2" are not prices, and neither are the figures of a date such as 3/4.
    else if (/[\p{L}×*]$|(?<!\p{L})x ?$|\d[/-]$/iu.test(before) || /^(?:[\p{L}%°:]|\s?%|[/-]\d)/u.test(after)) continue;
    const amount = worth(match[0].replace(new RegExp(SIGN, "gu"), ""), currency ?? home);
    if (!amount) continue;
    const next = /^[\s,;.]*([\p{L}\p{M}&'’]+)?/u.exec(text.slice(to));
    const free = !next?.[1] || nameAt(to + next[0].length - next[1].length) || known(next[1]);
    const score = (currency ? (loose ? 0.5 : 4) : 0) + (/[.,]\d{1,2}$/.test(match[0]) ? 2 : 0) + (free && !loose ? 1 : 0);
    // The minus can also stand before the sign: "−€30".
    const minus = inFront || MINUS.test(text.slice(0, from));
    if (minus && !inFront) from -= 1;
    if (!best || score >= best.score) best = { from, to, amount, currency: currency ?? home, score, minus };
  }
  return best;
}
