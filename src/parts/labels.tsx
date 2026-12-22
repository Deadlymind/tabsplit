"use client";

import { ArrowLeftRight, BedDouble, Car, HandCoins, HeartPulse, House, type LucideIcon, Plug, Receipt, ShoppingBag, ShoppingBasket, Ticket, Utensils } from "lucide-react";
import type { CSSProperties } from "react";
import { locale } from "@/i18n";
import { categoryOf } from "@/lib/split/categories";
import { daysBetween } from "@/lib/split/dates";
import { today } from "@/lib/split/ids";
import type { Entry } from "@/lib/split/types";

const ICONS: Record<string, LucideIcon> = {
  food: Utensils,
  groceries: ShoppingBasket,
  transport: Car,
  lodging: BedDouble,
  rent: House,
  utilities: Plug,
  fun: Ticket,
  shopping: ShoppingBag,
  health: HeartPulse,
  other: Receipt,
  transfer: ArrowLeftRight,
  income: HandCoins,
};

/** The sign of a category, or of a repayment or a refund, on a round ground in its colour. */
export function EntrySign({ entry, size = 40 }: { entry: Pick<Entry, "kind" | "category">; size?: number }) {
  const Icon = ICONS[entry.kind === "expense" ? categoryOf(entry.category).id : entry.kind] ?? Receipt;
  const colour = entry.kind === "transfer" ? "var(--edge)" : entry.kind === "income" ? "var(--olive)" : categoryOf(entry.category).color;
  return (
    <span className="entry-sign" aria-hidden="true" style={{ "--sign": colour, width: size, height: size } as CSSProperties}>
      <Icon size={Math.round(size * 0.48)} strokeWidth={2.2} />
    </span>
  );
}

const capital = (text: string, lang: string) => {
  const [first = "", ...rest] = [...text];
  return first.toLocaleUpperCase(lang) + rest.join("");
};

/** A calendar day in words. The time zone is left out of it, so it is the same day everywhere. */
const inWords = (day: string, lang: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang, { ...options, timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** "Today", "Yesterday" or "Friday, 9 October", with the year when it is not this one. */
export function dayLabel(day: string, lang = locale(), now = today()): string {
  const ago = daysBetween(now, day);
  if (ago === 0 || ago === -1) return capital(new Intl.RelativeTimeFormat(lang, { numeric: "auto" }).format(ago, "day"), lang);
  return capital(inWords(day, lang, { weekday: "long", day: "numeric", month: "long", ...(day.slice(0, 4) === now.slice(0, 4) ? {} : { year: "numeric" }) }), lang);
}

/** "9 Oct 2026" */
export const shortDay = (day: string, lang = locale()): string => inWords(day, lang, { day: "numeric", month: "short", year: "numeric" });

/** "October 2026" */
export const monthLabel = (month: string, lang = locale(), length: "long" | "short" = "long"): string => capital(inWords(`${month}-15`, lang, { month: length, year: "numeric" }), lang);

/** For the class "fit": how many letters have to find room. Marks for the direction of writing take none. */
export const lettersOf = (text: string) => ({ "--chars": text.replace(/[\u200e\u200f\u061c]/gu, "").length || 1 }) as CSSProperties;

/** "Ana, Tom and Jo" */
export const listOf = (names: readonly string[], lang = locale()): string => new Intl.ListFormat(lang, { type: "conjunction" }).format(names);
