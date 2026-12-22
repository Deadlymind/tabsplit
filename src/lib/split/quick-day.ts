import { daysBetween, isDay, isLikelyDay } from "./dates";
import { decimalMark } from "./money";
import { plain } from "./quick-words";

/** Names of the months and days in the language of the page and in English, without the short ones that are also words. */
export function calendarWords(lang: string): { months: Map<string, number>; days: Map<string, number> } {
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

const written = (year: number | string, month: number, day: number) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** The year is left out when people write a date. The nearest one is meant, and rarely one far ahead. */
export function nearestYear(month: number, day: number, today: string): string | null {
  const year = Number(today.slice(0, 4));
  const found = [year - 1, year, year + 1].map((one) => written(one, month, day)).filter((one) => isDay(one) && daysBetween(today, one) <= 31);
  return found.at(-1) ?? null;
}

/**
 * A date in figures: "2026-12-24", "24.12.", "24.12.2026", "24/12". Null when it can be read in two ways, as "3/4" in
 * English. It is not sure when it can also be a price: "24.12" where cents stand behind a comma, "24.12." elsewhere.
 */
export function dateInFigures(text: string, dotBehind: boolean, today: string, lang: string): { day: string; sure: boolean } | null {
  const full = (day: string) => (isLikelyDay(day) ? { day, sure: true } : null);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return full(text);
  const [, one, sign, two, year] = /^(\d{1,2})([./-])(\d{1,2})(?:\2(\d{4}|\d{2}))?$/.exec(text) ?? [];
  if (!one || (!year && sign === "-") || text === "24/7") return null;
  let [day, month] = [Number(one), Number(two)];
  if (sign === "/") {
    if (lang === "en" && day <= 12 && month <= 12 && day !== month) return null;
    if (month > 12 || ["ja", "ko", "zh"].includes(lang)) [day, month] = [month, day];
  }
  if (year) return full(written(year.length === 2 ? `20${year}` : year, month, day));
  const hints = sign === "." ? Number(dotBehind) + Number(decimalMark() === ",") : 2;
  const near = hints ? nearestYear(month, day, today) : null;
  return near ? { day: near, sure: hints === 2 } : null;
}
