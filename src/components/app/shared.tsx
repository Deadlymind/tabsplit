"use client";

import { locale, t } from "@/i18n";
import { useLocale } from "@/use-locale";

import { createElement, useState } from "react";
import {
  ArrowLeftRight,
  BedDouble,
  Car,
  HandCoins,
  HeartPulse,
  House,
  Plug,
  Receipt,
  ShoppingBag,
  ShoppingBasket,
  Ticket,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { categoryOf, memberColor } from "@/lib/split/categories";
import { formatMoney, parseAmount, toDecimalString } from "@/lib/split/money";
import type { Entry, Group } from "@/lib/split/types";
import { cn } from "@/lib/utils";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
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
};

/** The icon for a category id, or for a transfer or income entry. */
export function Glyph({ name, className, style }: { name: string; className?: string; style?: React.CSSProperties }) {
  const icon = name === "transfer" ? ArrowLeftRight : name === "income" ? HandCoins : (CATEGORY_ICONS[categoryOf(name).id] ?? Receipt);
  return createElement(icon, { className, style, "aria-hidden": true });
}

/** Round badge for an entry: its category, or an arrow for transfers and a coin for income. */
export function EntryIcon({ entry, className }: { entry: Pick<Entry, "kind" | "category">; className?: string }) {
  const color = entry.kind === "transfer" ? "var(--muted-foreground)" : entry.kind === "income" ? "var(--pos)" : categoryOf(entry.category).color;
  return (
    <span
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", className)}
      style={{ backgroundColor: `color-mix(in oklch, ${color} 16%, transparent)`, color }}
      aria-hidden="true"
    >
      <Glyph name={entry.kind === "expense" ? entry.category : entry.kind} className="size-[18px]" />
    </span>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = [...parts[0]][0] ?? "";
  const second = parts.length > 1 ? ([...parts[parts.length - 1]][0] ?? "") : "";
  return (first + second).toUpperCase();
}

export function Avatar({ name, index, className }: { name: string; index: number; className?: string }) {
  const color = memberColor(index);
  return (
    <span
      className={cn("flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold", className)}
      style={{ backgroundColor: `color-mix(in oklch, ${color} 22%, transparent)`, color: `color-mix(in oklch, ${color} 70%, var(--foreground))` }}
      aria-hidden="true"
    >
      <bdi translate="no">{initials(name)}</bdi>
    </span>
  );
}

/** Looks a member up by id; people removed from the group show as "Someone". */
export function memberLookup(group: Group) {
  const byId = new Map(group.members.map((m, index) => [m.id, { ...m, index }]));
  return {
    name: (id: string) => byId.get(id)?.name ?? t("Someone"),
    index: (id: string) => byId.get(id)?.index ?? 0,
  };
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (locale() !== "en") return new Intl.ListFormat(locale(), { type: "conjunction" }).format(names);
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Toast content lives outside the owner's render tree and may outlast a language change. */
export function LiveMessage({ render }: { render: () => string }) {
  useLocale();
  return <span translate="no">{render()}</span>;
}

export function Money({
  value,
  currency,
  tone = false,
  signed = false,
  className,
}: {
  value: number;
  currency: string;
  /** Green when positive, coral when negative. */
  tone?: boolean;
  /** Always show a + or − sign. */
  signed?: boolean;
  className?: string;
}) {
  const lang = useLocale();
  const text = formatMoney(Math.abs(value), currency, lang);
  const sign = value < 0 ? "−" : signed && value > 0 ? "+" : "";
  return (
    <span dir="ltr" translate="no" className={cn("num whitespace-nowrap", tone && value > 0 && "text-pos", tone && value < 0 && "text-neg", className)}>
      {sign}
      {text}
    </span>
  );
}

const inputClass =
  "num h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-right text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive dark:bg-input/30";

/**
 * Amount field that works in minor units. The text the person types is kept as they typed it
 * (so "12." does not jump to "12.00" mid-keystroke) and tidied when the field loses focus.
 */
export function MoneyInput({
  value,
  decimals,
  onValueChange,
  className,
  placeholder,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: number;
  decimals: number;
  onValueChange: (minor: number) => void;
}) {
  const show = (v: number) => (v > 0 ? toDecimalString(v, decimals) : "");
  const [text, setText] = useState(() => show(value));
  const [known, setKnown] = useState(value);
  const [shownDecimals, setShownDecimals] = useState(decimals);
  if (decimals !== shownDecimals) {
    // The currency changed: write the figure again with the new number of decimals.
    setShownDecimals(decimals);
    setKnown(value);
    setText(show(value));
  } else if (value !== known) {
    // Changed from outside (a fix button, a different entry): show the new figure.
    setKnown(value);
    if ((parseAmount(text, decimals) ?? 0) !== value) setText(show(value));
  }
  return (
    <input
      {...props}
      type="text"
      dir="ltr"
      inputMode={decimals === 0 ? "numeric" : "decimal"}
      autoComplete="off"
      enterKeyHint="done"
      placeholder={placeholder ?? toDecimalString(0, decimals)}
      className={cn(inputClass, className)}
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const parsed = parseAmount(raw, decimals) ?? 0;
        setKnown(parsed);
        onValueChange(parsed);
      }}
      onBlur={(e) => {
        setText(show(value));
        props.onBlur?.(e);
      }}
    />
  );
}

/**
 * Small number field for percentages and shares, stored as hundredths (12.5 → 1250).
 */
export function HundredthsInput({
  value,
  onValueChange,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type"> & { value: number; onValueChange: (hundredths: number) => void }) {
  const show = (v: number) => (v > 0 ? String(v / 100) : "");
  const [text, setText] = useState(() => show(value));
  const [known, setKnown] = useState(value);
  if (value !== known) {
    setKnown(value);
    if ((parseAmount(text, 2) ?? 0) !== value) setText(show(value));
  }
  return (
    <input
      {...props}
      type="text"
      dir="ltr"
      inputMode="decimal"
      autoComplete="off"
      placeholder="0"
      className={cn(inputClass, className)}
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        const parsed = parseAmount(raw, 2) ?? 0;
        setKnown(parsed);
        onValueChange(parsed);
      }}
      onBlur={(e) => {
        setText(show(value));
        props.onBlur?.(e);
      }}
    />
  );
}

export const fieldClass =
  "h-11 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive dark:bg-input/30";

/** Native select styled like the other fields: the platform picker is the best one on a phone. */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select {...props} className={cn(fieldClass, "appearance-none bg-[length:16px] bg-[right_0.6rem_center] bg-no-repeat pr-9", className)} style={{ backgroundImage: CHEVRON, ...props.style }}>
      {children}
    </select>
  );
}

const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`;

/** Group accent colours. The stored value is the key. */
export const GROUP_COLORS: Record<string, string> = {
  lime: "oklch(0.8 0.19 128)",
  sky: "oklch(0.7 0.13 235)",
  coral: "oklch(0.7 0.17 30)",
  violet: "oklch(0.65 0.17 295)",
  amber: "oklch(0.8 0.15 80)",
  teal: "oklch(0.7 0.11 190)",
  pink: "oklch(0.7 0.18 345)",
  slate: "oklch(0.6 0.03 265)",
};

export function groupColor(key: string): string {
  return GROUP_COLORS[key] ?? GROUP_COLORS.lime;
}

export function GroupBadge({ group, className }: { group: Pick<Group, "emoji" | "color">; className?: string }) {
  const color = groupColor(group.color);
  return (
    <span
      className={cn("flex size-12 shrink-0 items-center justify-center rounded-2xl text-2xl", className)}
      style={{ backgroundColor: `color-mix(in oklch, ${color} 26%, transparent)` }}
      aria-hidden="true"
    >
      {group.emoji}
    </span>
  );
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();
function dateFormat(kind: "day" | "month" | "short") {
  const lang = locale();
  const key = lang + kind;
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(lang, kind === "day"
      ? { weekday: "short", day: "numeric", month: "short", year: "numeric" }
      : { month: kind === "short" ? "short" : "long", year: kind === "short" ? "2-digit" : "numeric" });
    dateFormats.set(key, format);
  }
  return format;
}

function localDate(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** "2026-10-09" → "Fri, 9 Oct 2026" in the selected language. */
export function formatDate(date: string): string {
  return dateFormat("day").format(localDate(date));
}

/** "2026-10" → "October 2026". */
export function formatMonth(month: string, short = false): string {
  const d = localDate(`${month}-01`);
  return dateFormat(short ? "short" : "month").format(d);
}

/** Starts a download of generated content. Nothing is sent anywhere. */
export function download(filename: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
