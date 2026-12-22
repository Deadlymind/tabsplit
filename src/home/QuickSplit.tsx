"use client";

import { Minus, Plus } from "lucide-react";
import { useId, useState } from "react";
import { t } from "@/i18n";
import { countPhrase } from "@/lib/split/presentation";
import { quickSplit } from "@/lib/split/quick";
import { HundredthsInput, MoneyInput } from "@/parts/amounts";
import { useLocale } from "@/use-locale";

const TIPS = [0, 10, 15, 18, 20];
const MOST_PEOPLE = 30;

/** One bill for a moment: nothing is saved. Amounts have no currency here, because none was asked for. */
export function QuickSplit() {
  const lang = useLocale();
  const id = useId();
  const [total, setTotal] = useState(8640);
  const [people, setPeople] = useState(4);
  /** Hundredths of a percent. */
  const [tip, setTip] = useState(1500);
  const [uneven, setUneven] = useState(false);
  /** Hundredths of a share for each person. */
  const [weights, setWeights] = useState<number[]>([]);

  const numbers = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const written = (minor: number) => numbers.format(minor / 100);
  const percent = (value: number) => (value / 100).toLocaleString(lang, { style: "percent", maximumFractionDigits: 2 });
  const shares = Array.from({ length: people }, (_, i) => weights[i] ?? 100);
  const nobody = uneven && shares.every((share) => share === 0);
  const result = quickSplit(total, people, tip / 100, uneven && !nobody ? shares.map((share) => share / 100) : undefined);
  const even = !uneven || shares.every((share) => share === shares[0]);
  const [low, high] = [Math.min(...result.perPerson), Math.max(...result.perPerson)];
  const pay = (amount: number) => countPhrase(result.perPerson.filter((one) => one === amount).length, "{count} person pays {amount}", "{count} people pay {amount} each").replace("{amount}", written(amount));
  const setWeight = (i: number, value: number) => setWeights(shares.map((share, at) => (at === i ? Math.max(0, value) : share)));

  return (
    <section id="quick-split" className="quick" aria-labelledby="quick-title">
      <div className="wrap">
        <div className="quick-ask">
          <h2 id="quick-title">Just one bill?</h2>
          <p>Type the total, say how many of you there are and add a tip. For a one-off, this is all you need; nothing is saved.</p>
          <div className="quick-fields">
            <div className="field">
              <label htmlFor={`${id}-total`}>Bill total</label>
              <MoneyInput id={`${id}-total`} value={total} currency="EUR" onValue={setTotal} />
            </div>
            <div className="field" role="group" aria-labelledby={`${id}-people`}>
              <span className="label" id={`${id}-people`}>
                People
              </span>
              <div className="stepper">
                <button type="button" className="icon-button" onClick={() => setPeople(people - 1)} disabled={people <= 1} aria-label={t("One person fewer")}>
                  <Minus size={22} strokeWidth={2.6} aria-hidden="true" />
                </button>
                <output aria-live="polite">{people.toLocaleString(lang)}</output>
                <button type="button" className="icon-button" onClick={() => setPeople(people + 1)} disabled={people >= MOST_PEOPLE} aria-label={t("One person more")}>
                  <Plus size={22} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </div>
            </div>
            <fieldset className="field quick-tip">
              <legend>Tip</legend>
              <div className="segments">
                {TIPS.map((one) => (
                  <label key={one}>
                    <input type="radio" name={`${id}-tip`} checked={tip === one * 100} onChange={() => setTip(one * 100)} />
                    <span>{percent(one)}</span>
                  </label>
                ))}
                <span className="quick-own">
                  <HundredthsInput value={tip} most={100_000} onValue={setTip} aria-label={t("Custom tip percentage")} />
                  <span aria-hidden="true">%</span>
                </span>
              </div>
            </fieldset>
          </div>
          <label className="switch">
            <input type="checkbox" role="switch" checked={uneven} onChange={(event) => setUneven(event.target.checked)} />
            <span>
              <b>Uneven shares</b>
              <span>Someone had more, or a couple pays as one.</span>
            </span>
          </label>
          {uneven && (
            <ul className="quick-shares">
              {shares.map((share, i) => {
                const person = t("Person {number}", { number: (i + 1).toLocaleString(lang) });
                return (
                  <li key={i}>
                    <label htmlFor={`${id}-share-${i}`}>{person}</label>
                    <HundredthsInput id={`${id}-share-${i}`} value={share} most={10_000} onValue={(value) => setWeight(i, value)} />
                    <span className="sum">{written(result.perPerson[i])}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="quick-answer" aria-live="polite">
          <p>{people === 1 ? t("You pay") : even ? t("Each person pays") : t("The largest share")}</p>
          <p className="quick-figure display" dir="ltr" data-each={high}>
            {written(high)}
          </p>
          {nobody && <p>Nobody has a share, so all are counted the same.</p>}
          {even && low !== high && <p>{t("It does not divide evenly. For an exact total, {higher} and {lower}.", { higher: pay(high), lower: pay(low) })}</p>}
          <dl>
            <dt>Bill</dt>
            <dd>{written(total)}</dd>
            <dt>{t("Tip {percent}", { percent: percent(tip / 100) })}</dt>
            <dd>{written(result.tip)}</dd>
            <dt>Total</dt>
            <dd>{written(result.perPerson.reduce((sum, one) => sum + one, 0))}</dd>
          </dl>
        </div>
      </div>
    </section>
  );
}
