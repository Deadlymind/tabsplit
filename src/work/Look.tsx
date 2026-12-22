"use client";

import { useId } from "react";
import { t } from "@/i18n";
import { CURRENCIES } from "@/lib/split/money";
import type { Group } from "@/lib/split/types";
import { useLocale } from "@/use-locale";

const SIGNS = ["🧾", "🏖️", "✈️", "🏠", "🍕", "🍻", "🎿", "🏕️", "🚗", "🎉", "💡", "🛒", "🎁", "⚽", "🐶", "🌍"];
/** The names as they are stored. "coral" is the red cloth of the house. */
const CLOTHS: readonly [id: string, name: () => string][] = [
  ["coral", () => t("Red")],
  ["amber", () => t("Yellow")],
  ["lime", () => t("Green")],
  ["teal", () => t("Turquoise")],
  ["sky", () => t("Blue")],
  ["violet", () => t("Violet")],
  ["pink", () => t("Pink")],
  ["slate", () => t("Grey")],
];

const EURO = new Set("AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" "));
const BY_REGION: Record<string, string> = {
  US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", JP: "JPY", IN: "INR", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK",
  PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", TR: "TRY", BR: "BRL", MX: "MXN", AR: "ARS", CL: "CLP", CO: "COP", ZA: "ZAR",
  AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", JO: "JOD", EG: "EGP", MA: "MAD", DZ: "DZD", TN: "TND",
  SG: "SGD", HK: "HKD", TW: "TWD", KR: "KRW", CN: "CNY", TH: "THB", MY: "MYR", ID: "IDR", PH: "PHP", VN: "VND", PK: "PKR",
  BD: "BDT", NG: "NGN", KE: "KES", IL: "ILS", UA: "UAH", IS: "ISK", PE: "PEN",
};

/** The currency of the region this device is set to, or US dollars. */
export function likelyCurrency(language: string): string {
  try {
    const region = new Intl.Locale(language).maximize().region ?? "";
    return EURO.has(region) ? "EUR" : (BY_REGION[region] ?? "USD");
  } catch {
    return "USD";
  }
}

export type LookOf = Pick<Group, "name" | "emoji" | "color" | "currency">;

/** What a group is called, its sign, its tablecloth and its currency. */
type Props = {
  value: LookOf;
  onChange: (patch: Partial<LookOf>) => void;
  /** The currency stays once there are entries. */
  locked?: boolean;
};

export function Look({ value, onChange, locked = false }: Props) {
  useLocale();
  const id = useId();
  return (
    <div className="look">
      <div className="field look-name">
        <label htmlFor={`${id}-name`}>What is it called?</label>
        <input id={`${id}-name`} className="control" value={value.name} maxLength={80} autoComplete="off" placeholder={t("Weekend by the sea")} onChange={(event) => onChange({ name: event.target.value })} />
      </div>
      <div className="field look-currency">
        <label htmlFor={`${id}-currency`}>Currency</label>
        <select id={`${id}-currency`} className="control" value={value.currency} disabled={locked} aria-describedby={locked ? `${id}-locked` : undefined} onChange={(event) => onChange({ currency: event.target.value })}>
          {CURRENCIES.map(({ code, name }) => (
            <option key={code} value={code}>{`${code}, ${t(name)}`}</option>
          ))}
        </select>
        {locked && (
          <p id={`${id}-locked`} className="hint">
            It stays as it is once there are entries. A single expense can be in any currency.
          </p>
        )}
      </div>
      <fieldset className="field">
        <legend>Tablecloth</legend>
        <div className="swatches">
          {CLOTHS.map(([color, name]) => (
            <label key={color} title={name()}>
              <input type="radio" name={`${id}-cloth`} value={color} checked={value.color === color} aria-label={name()} onChange={() => onChange({ color })} />
              <span className={`cloth cloth-${color}`} />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Sign</legend>
        <div className="signs">
          {[...new Set([...SIGNS, value.emoji])].map((sign) => (
            <label key={sign}>
              <input type="radio" name={`${id}-sign`} value={sign} checked={value.emoji === sign} aria-label={sign} onChange={() => onChange({ emoji: sign })} />
              <span aria-hidden="true">{sign}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
