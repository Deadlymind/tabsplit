"use client";

import { Check, Plus, X } from "lucide-react";
import type { CSSProperties, KeyboardEvent } from "react";
import { t } from "@/i18n";
import type { Plate as Served } from "@/lib/split/bill";
import { shortMoney } from "@/lib/split/money";
import type { Member } from "@/lib/split/types";
import { lettersOf } from "@/parts/labels";

/** The colour a dish has on every plate. */
export const dishColour = (index: number): string => `var(--dish-${(index % 9) + 1})`;

/** What lies on a plate, drawn along its rim: one piece for each dish and a pale one for tax and tip. */
function Food({ served, most }: { served: Served; most: number }) {
  if (served.total <= 0) return null;
  const pieces = [...served.portions.map((portion) => ({ key: portion.dishId, colour: dishColour(portion.index), amount: portion.amount })), { key: "extra", colour: "var(--edge)", amount: served.extra }].filter((piece) => piece.amount > 0);
  // Whoever ate more has more on the plate.
  const width = 5 + 4 * (served.total / most);
  const gap = pieces.length > 1 ? 1.4 : 0;
  let start = 0;
  return (
    <svg className="plate-food" viewBox="0 0 100 100" aria-hidden="true">
      {pieces.map(({ key, colour, amount }) => {
        const length = (amount / served.total) * 100;
        const from = start;
        start += length;
        const shown = Math.max(0.6, length - gap);
        return <circle key={key} cx="50" cy="50" r={46.5 - width / 2} pathLength={100} fill="none" strokeWidth={width} style={{ stroke: colour, strokeDasharray: `${shown} ${100 - shown}`, strokeDashoffset: -from }} />;
      })}
    </svg>
  );
}

type Props = {
  person: Member;
  served: Served;
  /** The largest sum on the table. */
  most: number;
  currency: string;
  /** Degrees around the table. */
  angle: number;
  /** The dish being handed out, and whether this person has some of it. */
  choosing?: { dish: string; has: boolean };
  /** This is the plate whose bill is shown. */
  chosen: boolean;
  /** A dish is being held over it. */
  over: boolean;
  onPress: (byKeyboard: boolean) => void;
  onKeyDown?: (event: KeyboardEvent) => void;
  onRename?: (name: string) => void;
  onRemove?: () => void;
  place: number;
};

export function Plate({ person, served, most, currency, angle, choosing, chosen, over, onPress, onKeyDown, onRename, onRemove, place }: Props) {
  const name = person.name.trim() || t("Person {number}", { number: place });
  const sum = shortMoney(served.total, currency);
  const label = choosing ? t("{name} had some of {dish}", { name, dish: choosing.dish }) : t("What {name} had", { name });
  return (
    <li className="plate lit" data-plate={person.id} data-choosing={choosing ? (choosing.has ? "yes" : "no") : undefined} data-chosen={chosen || undefined} data-over={over || undefined} style={{ "--angle": `${angle}deg` } as CSSProperties}>
      <button type="button" className="plate-face" aria-label={label} aria-pressed={choosing ? choosing.has : chosen} onClick={(event) => onPress(event.detail === 0)} onKeyDown={onKeyDown} />
      <Food served={served} most={most} />
      <div className="plate-text">
        {onRename ? (
          <input className="plate-name" dir="auto" value={person.name} maxLength={60} autoComplete="off" spellCheck={false} placeholder={t("Who?")} aria-label={t("Name of person {number}", { number: place })} onChange={(event) => onRename(event.target.value)} onFocus={(event) => event.target.select()} />
        ) : (
          <span className="plate-name" data-user-content="" dir="auto" title={person.name}>
            {person.name}
          </span>
        )}
        <span className="plate-sum sum fit" data-sum={served.total} style={lettersOf(sum)}>
          {sum}
        </span>
      </div>
      {choosing && (
        <span className="plate-mark" aria-hidden="true">
          {choosing.has ? <Check size={18} strokeWidth={3} /> : <Plus size={18} strokeWidth={2.6} />}
        </span>
      )}
      {onRemove && (
        <button type="button" className="plate-remove" aria-label={t("Remove {name}", { name })} title={t("Remove {name}", { name })} onClick={onRemove}>
          <X size={16} strokeWidth={2.6} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
