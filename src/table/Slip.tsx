"use client";

import { Plus, X } from "lucide-react";
import { type ClipboardEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, useEffect, useId, useRef } from "react";
import { flushSync } from "react-dom";
import { t } from "@/i18n";
import { addDish, type Bill, billInCurrency, changeDish, readLines, removeDish, type Served } from "@/lib/split/bill";
import { CURRENCIES, currencyDecimals, formatMoney, toFieldText } from "@/lib/split/money";
import { MoneyInput } from "@/parts/amounts";
import { useLocale } from "@/use-locale";
import { dishColour } from "./Plate";

/** "Ana, Tom and Jo", or a word for all and for nobody. */
function Eaters({ bill, members }: { bill: Bill; members: readonly string[] }) {
  const lang = useLocale();
  const names = bill.people.filter((person) => members.includes(person.id)).map((person) => person.name);
  if (!names.length) return <span className="dish-eaters dish-open">Nobody yet</span>;
  if (names.length === bill.people.length && names.length > 1) return <span className="dish-eaters">Everyone</span>;
  return (
    <span className="dish-eaters" data-user-content="">
      {new Intl.ListFormat(lang, { type: "conjunction" }).format(names)}
    </span>
  );
}

type ViewProps = {
  bill: Bill;
  served: Served;
  picked: { type: "dish" | "person"; id: string } | null;
  dragged: string | null;
  onPickDish: (dishId: string, byKeyboard: boolean) => void;
  onGrab: (event: ReactPointerEvent, dishId: string) => void;
};

/** The dishes, to be handed out. With a person chosen it shows what is theirs. */
export function Dishes({ bill, served, picked, dragged, onPickDish, onGrab }: ViewProps) {
  useLocale();
  const decimals = currencyDecimals(bill.currency);
  const person = picked?.type === "person" ? picked.id : null;
  const portions = new Map(person ? served.plates.find((plate) => plate.personId === person)?.portions.map((portion) => [portion.dishId, portion.amount]) : []);
  return (
    <ul className="dishes">
      {bill.dishes.map((dish, index) => {
        const theirs = person ? dish.members.includes(person) : null;
        const on = person ? theirs === true : picked?.id === dish.id;
        return (
          <li key={dish.id} className="dish" data-dish={dish.id} data-on={on || undefined} data-off={theirs === false || undefined} data-dragged={dragged === dish.id || undefined} onPointerDown={(event) => onGrab(event, dish.id)}>
            <span className="dish-dot" data-grip="" aria-hidden="true">
              <span style={{ background: dishColour(index) }} />
            </span>
            <button type="button" className="dish-main" aria-pressed={on} onClick={(event) => onPickDish(dish.id, event.detail === 0)}>
              <span className="dish-name" data-user-content="" title={dish.name.trim() || undefined}>
                {dish.name.trim() || t("Dish {number}", { number: index + 1 })}
              </span>{" "}
              <span className="dish-price sum">{toFieldText(person && theirs ? (portions.get(dish.id) ?? 0) : dish.amount, decimals)}</span>{" "}
              <Eaters bill={bill} members={dish.members} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type EditProps = {
  bill: Bill;
  onChange: (next: Bill, label?: string) => void;
  /** Off where the bill belongs to an entry that has these already. */
  withHead: boolean;
};

/** The same bill as fields: write dishes down, or paste the text of a receipt. */
export function DishFields({ bill, onChange, withHead }: EditProps) {
  useLocale();
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const goTo = useRef<string | null>(null);
  const decimals = currencyDecimals(bill.currency);
  const note = (text: string) => (window as unknown as { probe?: string[] }).probe?.push(`${performance.now().toFixed(1)}   ${text}`);
  note(`render ${bill.dishes.map((dish) => `${dish.id.slice(-3)}:${dish.name}:${dish.amount}`).join(" | ")}`);
  useEffect(() => {
    note("mounted");
    return () => {
      note("gone");
    };
  }, []);

  // A line that was just added is the one to write in.
  useEffect(() => {
    note(`effect goTo=${goTo.current?.slice(-3)}`);
    if (!goTo.current) return;
    const field = list.current?.querySelector<HTMLInputElement>(`[data-dish="${goTo.current}"] input`);
    field?.focus();
    note(`focus found=${!!field} active=${document.activeElement === field}`);
    goTo.current = null;
  });

  const add = () => {
    const next = addDish(bill, { name: "", amount: 0 });
    note(`add to ${bill.dishes.map((dish) => `${dish.id.slice(-3)}:${dish.name}:${dish.amount}`).join(" | ")}`);
    if (localStorage.getItem("probe") === "sync") {
      flushSync(() => onChange(next));
      list.current?.querySelector<HTMLInputElement>(`[data-dish="${next.dishes.at(-1)?.id}"] input`)?.focus();
      return;
    }
    goTo.current = next.dishes.at(-1)?.id ?? null;
    onChange(next);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number, field: "name" | "price") => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const row = event.currentTarget.closest("li");
    if (field === "name") row?.querySelector<HTMLInputElement>("input.money")?.focus();
    else if (index < bill.dishes.length - 1) row?.nextElementSibling?.querySelector("input")?.focus();
    else add();
  };
  const paste = (event: ClipboardEvent<HTMLInputElement>, dishId: string) => {
    const lines = readLines(event.clipboardData.getData("text"), decimals);
    if (lines.length < 2) return;
    event.preventDefault();
    // An empty line gives way to what was pasted.
    const here = bill.dishes.find((dish) => dish.id === dishId);
    const from = here && !here.name.trim() && !here.amount ? removeDish(bill, dishId) : bill;
    onChange(lines.reduce((next, line) => addDish(next, line), from));
  };

  return (
    <>
      {withHead && (
        <div className="slip-fields">
          <div className="field">
            <label htmlFor={`${id}-title`}>What it was</label>
            <input id={`${id}-title`} className="control" value={bill.title} maxLength={80} onChange={(event) => onChange({ ...bill, title: event.target.value }, "title")} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-currency`}>Currency</label>
            <select id={`${id}-currency`} className="control" value={bill.currency} onChange={(event) => onChange(billInCurrency(bill, event.target.value))}>
              {CURRENCIES.map(({ code, name }) => (
                <option key={code} value={code} title={t(name)}>
                  {code}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      <ul className="dishes" ref={list}>
        {bill.dishes.map((dish, index) => (
          <li key={dish.id} className="dish dish-edit" data-dish={dish.id}>
            <input className="control" value={dish.name} maxLength={80} placeholder={t("Dish {number}", { number: index + 1 })} aria-label={t("Name of dish {number}", { number: index + 1 })} onChange={(event) => onChange(changeDish(bill, dish.id, { name: event.target.value }), `name ${dish.id}`)} onKeyDown={(event) => onKeyDown(event, index, "name")} onPaste={(event) => paste(event, dish.id)} />
            <MoneyInput value={dish.amount} currency={bill.currency} aria-label={t("Price of dish {number}", { number: index + 1 })} onValue={(amount) => onChange(changeDish(bill, dish.id, { amount }), `price ${dish.id}`)} onKeyDown={(event) => onKeyDown(event, index, "price")} />
            <button type="button" className="icon-button" aria-label={t("Remove {name}", { name: dish.name.trim() || t("Dish {number}", { number: index + 1 }) })} onClick={() => onChange(removeDish(bill, dish.id))}>
              <X size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="text-button slip-add" data-once="" onClick={add}>
        <Plus size={18} strokeWidth={2.6} aria-hidden="true" />
        <span>Add a dish</span>
      </button>
    </>
  );
}

/** Tax, tip and the total. Both can be typed, also as a part of the dishes: "10%". */
export function Extras({ bill, onChange }: { bill: Bill; onChange: (next: Bill, label?: string) => void }) {
  const id = useId();
  const dishes = bill.dishes.reduce((sum, dish) => sum + dish.amount, 0);
  return (
    <div className="extras">
      <label htmlFor={`${id}-tax`}>Tax</label>
      <MoneyInput id={`${id}-tax`} className="extra" value={bill.tax} currency={bill.currency} percentOf={dishes} onValue={(tax) => onChange({ ...bill, tax }, "tax")} />
      <label htmlFor={`${id}-tip`}>Tip</label>
      <MoneyInput id={`${id}-tip`} className="extra" value={bill.tip} currency={bill.currency} percentOf={dishes} onValue={(tip) => onChange({ ...bill, tip }, "tip")} />
      <span className="extras-total">Total</span>
      <span className="extras-total sum" data-total="">
        {formatMoney(dishes + bill.tax + bill.tip, bill.currency)}
      </span>
    </div>
  );
}
