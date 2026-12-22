"use client";

import { Check, WandSparkles } from "lucide-react";
import { locale, t } from "@/i18n";
import type { RemainderFix } from "@/lib/split/compute";
import type { Group } from "@/lib/split/types";
import { listOf } from "@/parts/labels";
import { nameIn } from "./words";

type Props = {
  group: Group;
  total: number;
  sum: number;
  fix: RemainderFix | null;
  /** An amount or a percentage as text. */
  print: (value: number) => string;
  /** The sentence for what is left over. */
  open: (left: string) => string;
  onFix: (values: Record<string, number>) => void;
};

/** Whether the figures of all people add up, and one button that makes them do so. */
export function Remainder({ group, total, sum, fix, print, open, onFix }: Props) {
  if (total <= 0) return null;
  const left = total - sum;
  if (left === 0)
    return (
      <p className="adds-up" role="status">
        <Check size={18} strokeWidth={2.8} aria-hidden="true" />
        <span translate="no">{t("Adds up to {amount}", { amount: print(total) })}</span>
      </p>
    );
  const amount = print(Math.abs(left));
  const names = fix?.targets.map(nameIn(group)) ?? [];
  const label = !fix
    ? null
    : fix.how === "scale"
      ? t("Scale down to fit")
      : fix.how === "spread"
        ? t("Spread {amount} across everyone", { amount })
        : names.length <= 3
          ? t("Give {amount} to {names}", { amount, names: listOf(names) })
          : t("Split {amount} between the other {count}", { amount, count: names.length.toLocaleString(locale()) });
  return (
    <div className="remainder" role="status" data-over={left < 0 || undefined}>
      <span translate="no">{left > 0 ? open(amount) : t("{amount} too much", { amount })}</span>
      {fix && (
        <button type="button" className="btn btn-small" onClick={() => onFix(fix.values)}>
          <WandSparkles size={17} strokeWidth={2.2} aria-hidden="true" />
          <span translate="no">{label}</span>
        </button>
      )}
    </div>
  );
}
