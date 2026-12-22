"use client";

import { type ComponentProps, useState } from "react";
import { currencyDecimals, decimalMark, normalizeNumberInput, parseAmount, parseRate, toFieldText } from "@/lib/split/money";
import { useLocale } from "@/use-locale";

type InputProps = Omit<ComponentProps<"input">, "value" | "onChange">;
type Props = InputProps & {
  /** Zero leaves the field empty. */
  value: number;
  onValue: (value: number) => void;
};

/**
 * A number that can be typed key by key. What was typed stays as it is until the field is left, and what cannot be
 * read counts as nothing and is marked.
 */
function Typed({ value, onValue, read, write, className = "control", onBlur, ...input }: Props & { read: (text: string) => number | null; write: (value: number) => string }) {
  // The sign before the cents follows the language.
  useLocale();
  const [typed, setTyped] = useState<{ text: string; value: number; wrong: boolean } | null>(null);
  // Undo, or a change elsewhere, takes the place of what was typed.
  const mine = typed?.value === value ? typed : null;
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      dir="ltr"
      {...input}
      className={`${className} money`}
      value={mine ? mine.text : value ? write(value) : ""}
      aria-invalid={mine?.wrong || input["aria-invalid"] || undefined}
      onChange={(event) => {
        const text = event.target.value;
        const number = text.trim() ? read(text) : 0;
        setTyped({ text, value: number ?? 0, wrong: number === null });
        onValue(number ?? 0);
      }}
      onBlur={(event) => {
        if (!mine?.wrong) setTyped(null);
        onBlur?.(event);
      }}
    />
  );
}

/** An amount in minor units of a currency. With `percentOf`, "10%" stands for that part of it. */
export function MoneyInput({ currency, percentOf, ...props }: Props & { currency: string; percentOf?: number }) {
  const decimals = currencyDecimals(currency);
  const read = (text: string) => {
    const percent = percentOf === undefined ? null : /^\s*([\d.,\s]+)[%٪]\s*$/.exec(normalizeNumberInput(text));
    if (!percent || percentOf === undefined) return parseAmount(text, decimals);
    const part = parseRate(percent[1]);
    return part === null || part > 1000 ? null : Math.floor((percentOf * Math.round(part * 100) + 5000) / 10_000);
  };
  return <Typed placeholder={toFieldText(0, decimals)} {...props} read={read} write={(value) => toFieldText(value, decimals)} />;
}

/** A percentage or a number of shares, kept in hundredths: 12.5 is 1250. */
export function HundredthsInput({ most = 1_000_000, ...props }: Props & { most?: number }) {
  const read = (text: string) => {
    const value = parseAmount(text.replace(/[%٪]\s*$/, ""), 2);
    return value === null || value > most ? null : value;
  };
  return <Typed placeholder="0" {...props} read={read} write={(value) => String(value / 100).replace(".", decimalMark())} />;
}
