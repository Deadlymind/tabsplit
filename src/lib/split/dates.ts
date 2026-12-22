/**
 * Calendar days as "2026-10-31". Everything here counts days on the calendar and never hours, so a clock change
 * or another time zone cannot move an entry to the day before.
 */
const pad = (n: number, size = 2) => String(n).padStart(size, "0");
const partsOf = (day: string) => day.split("-").map(Number) as [number, number, number];
const written = (year: number, month: number, day: number) => `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

const isLeap = (year: number) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeap(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = partsOf(value);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/** The days a form or a list may give. A year that is only half typed, such as 0202, is none of them. */
export const FIRST_DAY = "1900-01-01";
export const LAST_DAY = "2999-12-31";
export const isLikelyDay = (value: string): boolean => isDay(value) && value >= FIRST_DAY && value <= LAST_DAY;

/** The nearest day that exists: "2026-02-31" becomes the 28th. Null when it is not written like a day at all. */
export function repairDay(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = partsOf(value);
  const real = Math.min(12, Math.max(1, month));
  return written(year, real, Math.min(daysInMonth(year, real), Math.max(1, day)));
}

const dayNumber = (day: string) => {
  const [y, m, d] = partsOf(day);
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  return Math.round(date.getTime() / 86_400_000);
};

export function addDays(day: string, count: number): string {
  const date = new Date((dayNumber(day) + count) * 86_400_000);
  return written(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** Months later on the same day of the month, or on the last day when the month is shorter. */
export function addMonths(day: string, count: number): string {
  const [year, month, date] = partsOf(day);
  const total = year * 12 + (month - 1) + count;
  const [y, m] = [Math.floor(total / 12), (((total % 12) + 12) % 12) + 1];
  return written(y, m, Math.min(date, daysInMonth(y, m)));
}

/** Days from one day to the other, negative when the second is earlier. */
export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

/** 0 is Sunday. */
export const weekday = (day: string): number => (((dayNumber(day) + 4) % 7) + 7) % 7;
