"use client";

import { useId, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { HundredthsInput, MoneyInput } from "@/components/app/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useLocale } from "@/use-locale";
import { t } from "@/i18n";
import { countPhrase } from "@/lib/split/presentation";
import { quickSplit } from "@/lib/split/quick";
import { cn } from "@/lib/utils";

const TIPS = [0, 10, 15, 18, 20];
const MAX_PEOPLE = 30;

/** The homepage receipt uses plain decimals and signed balances, without a currency symbol. */
export function ReceiptAmount({ value }: { value: string }) {
  const lang = useLocale();
  const sign = /^[+−]/.test(value) ? value[0] : "";
  const amount = Number(value.slice(sign.length));
  return <bdi dir="ltr" translate="no">{sign}{amount.toLocaleString(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</bdi>;
}

/** One-off bill split: nothing is saved, nothing leaves the page. */
export function QuickSplitter() {
  const lang = useLocale();
  const numbers = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt = (minor: number) => numbers.format(minor / 100);
  const percent = (value: number) => (value / 100).toLocaleString(lang, { style: "percent", maximumFractionDigits: 2 });
  const id = useId();
  const [total, setTotal] = useState(8640);
  const [people, setPeople] = useState(4);
  const [tip, setTip] = useState(1500); // hundredths of a percent
  const [uneven, setUneven] = useState(false);
  const [weights, setWeights] = useState<number[]>([]); // hundredths of a share, per person

  const shares = Array.from({ length: people }, (_, i) => weights[i] ?? 100);
  const result = quickSplit(total, people, tip / 100, uneven ? shares.map((w) => w / 100) : undefined);
  const even = !uneven || shares.every((w) => w === shares[0]);
  const low = Math.min(...result.perPerson);
  const high = Math.max(...result.perPerson);
  const paymentGroup = (amount: number) => {
    const n = result.perPerson.filter((value) => value === amount).length;
    return countPhrase(n, "{count} person pays {amount}", "{count} people pay {amount} each").replace("{amount}", fmt(amount));
  };
  const setWeight = (i: number, value: number) => {
    const next = [...shares];
    next[i] = value;
    setWeights(next);
  };
  const stepper = "size-11 shrink-0 rounded-full";

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
      <div className="space-y-5">
        <div>
          <label htmlFor={`${id}-total`} className="mb-1.5 block text-sm font-medium">
            Bill total
          </label>
          <MoneyInput id={`${id}-total`} value={total} decimals={2} onValueChange={setTotal} className="h-14 text-2xl font-medium" />
        </div>

        <div>
          <div className="mb-1.5 text-sm font-medium" id={`${id}-people`}>
            People
          </div>
          <div className="flex items-center gap-3" role="group" aria-labelledby={`${id}-people`}>
            <Button type="button" variant="outline" className={stepper} onClick={() => setPeople(Math.max(1, people - 1))} disabled={people <= 1} aria-label="One person fewer">
              <Minus />
            </Button>
            <output className="num w-10 text-center text-2xl font-medium" aria-live="polite">
              {people.toLocaleString(lang)}
            </output>
            <Button type="button" variant="outline" className={stepper} onClick={() => setPeople(Math.min(MAX_PEOPLE, people + 1))} disabled={people >= MAX_PEOPLE} aria-label="One person more">
              <Plus />
            </Button>
          </div>
        </div>

        <div>
          <div className="mb-1.5 text-sm font-medium" id={`${id}-tip`}>
            Tip
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-labelledby={`${id}-tip`}>
            {TIPS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={tip === t * 100}
                onClick={() => setTip(t * 100)}
                className={cn(
                  "num h-11 min-w-13 rounded-full border px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                  tip === t * 100 ? "border-foreground bg-foreground text-background" : "border-input hover:bg-muted",
                )}
              >
                {percent(t)}
              </button>
            ))}
            <div className="relative w-24">
              <HundredthsInput value={tip} onValueChange={(v) => setTip(Math.min(v, 100000))} className="pr-7" aria-label="Custom tip percentage" />
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">%</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border p-3">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="block text-sm font-medium">Uneven shares</span>
              <span className="block text-xs text-muted-foreground">Someone had more, or a couple pays as one.</span>
            </span>
            <Switch checked={uneven} onCheckedChange={setUneven} aria-label="Uneven shares" />
          </label>
          {uneven && (
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {shares.map((w, i) => (
                <li key={i} className="flex items-center gap-2">
                  <label htmlFor={`${id}-w-${i}`} className="min-w-0 flex-1 truncate text-sm">
                    {t("Person {number}", { number: (i + 1).toLocaleString(lang) })}
                  </label>
                  <Button type="button" variant="outline" className="size-10 shrink-0 rounded-full" onClick={() => setWeight(i, Math.max(0, w - 50))} disabled={w === 0} aria-label={`Half a share less for person ${i + 1}`}>
                    <Minus />
                  </Button>
                  <HundredthsInput id={`${id}-w-${i}`} value={w} onValueChange={(v) => setWeight(i, v)} className="h-10 w-14 px-1 text-center" />
                  <Button type="button" variant="outline" className="size-10 shrink-0 rounded-full" onClick={() => setWeight(i, w + 50)} aria-label={`Half a share more for person ${i + 1}`}>
                    <Plus />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* The answer, printed like a till receipt. */}
      <div className="drop-shadow-[0_10px_24px_rgba(0,0,0,0.12)]">
        <div className="receipt-edge bg-card px-5 pt-6 text-card-foreground sm:px-7" aria-live="polite">
          <div className="pb-6">
            <div className="text-center font-heading text-sm font-extrabold tracking-[0.2em] uppercase">Quick split</div>
            <div className="mt-4 space-y-1.5 text-sm">
              <div className="flex items-baseline gap-2">
                <span>Bill</span>
                <span className="leader" />
                <span className="num">{fmt(total)}</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span>Tip {percent(tip / 100)}</span>
                <span className="leader" />
                <span className="num">{fmt(result.tip)}</span>
              </div>
              <div className="flex items-baseline gap-2 border-t border-dashed border-foreground/30 pt-2 font-semibold">
                <span>Total</span>
                <span className="leader" />
                <span className="num">{fmt(result.grandTotal)}</span>
              </div>
            </div>

            {even ? (
              <div className="mt-6 text-center">
                <div className="text-xs tracking-wider text-muted-foreground uppercase">{people === 1 ? "You pay" : "Each person pays"}</div>
                <div dir="ltr" className="num mt-1 text-5xl font-medium tracking-tight">{fmt(high)}</div>
                {low !== high && (
                  <p translate="no" className="mx-auto mt-2 max-w-64 text-xs text-muted-foreground">
                    {t("It does not divide evenly. For an exact total, {higher} and {lower}.", {
                      higher: paymentGroup(high),
                      lower: paymentGroup(low),
                    })}
                  </p>
                )}
              </div>
            ) : (
              <ul className="mt-5 space-y-1.5 text-sm">
                {result.perPerson.map((p, i) => (
                  <li key={i} className="flex items-baseline gap-2">
                    <span>
                      {t("Person {number}", { number: (i + 1).toLocaleString(lang) })} <span className="text-xs text-muted-foreground">× {(shares[i] / 100).toLocaleString(lang)}</span>
                    </span>
                    <span className="leader" />
                    <span className="num font-medium">{fmt(p)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-6 text-center text-[11px] tracking-wider text-muted-foreground uppercase">{t("Adds up to {amount}", { amount: fmt(result.perPerson.reduce((a, b) => a + b, 0)) })} · nothing saved</p>
          </div>
        </div>
      </div>
    </div>
  );
}
