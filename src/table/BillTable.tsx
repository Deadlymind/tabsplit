"use client";

import { type CSSProperties, type KeyboardEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { plural, t } from "@/i18n";
import { type Bill, giveTo, removePerson, serve, shareAmong, toggleShare } from "@/lib/split/bill";
import { newId } from "@/lib/split/ids";
import { currencyDecimals, formatMoney, toFieldText } from "@/lib/split/money";
import { useLocale } from "@/use-locale";
import { dishColour, Plate } from "./Plate";
import { MOST_AROUND, MOST_IN_THE_MIDDLE, plateColumns, seats } from "./seats";
import { Dishes, DishFields, Extras } from "./Slip";
import { useDrag } from "./useDrag";
import "./table.css";

type Props = {
  bill: Bill;
  /** Changes with the same label that follow each other quickly are one step to undo. */
  onChange: (next: Bill, label?: string) => void;
  /** Off inside a group: the people, the title and who paid are settled elsewhere. */
  ownPeople?: boolean;
  editing: boolean;
  onEditing: (editing: boolean) => void;
  /** A long table also where a round one would fit. */
  long?: boolean;
  /** Most people around a table that has a life of its own. */
  mostPeople?: number;
};
type Picked = { type: "dish" | "person"; id: string } | null;

/**
 * A bill in the middle of a table, with a plate for everyone. A dish finds its people by dragging, by tapping it and
 * then the plates, by tapping a plate and then the dishes, or with the keyboard alone.
 */
export function BillTable({ bill, onChange, ownPeople = false, editing, onEditing, long = false, mostPeople = 16 }: Props) {
  useLocale();
  const root = useRef<HTMLDivElement>(null);
  const [chosen, setPicked] = useState<Picked>(null);
  const served = serve(bill);
  const { drag, carried, grab, wasDragged } = useDrag((dishId, personId) => onChange(giveTo(bill, dishId, personId)));

  // What was picked can have gone since, with a step back for example.
  const picked = editing || !chosen || !(chosen.type === "dish" ? bill.dishes : bill.people).some(({ id }) => id === chosen.id) ? null : chosen;
  const dish = picked?.type === "dish" ? bill.dishes.find(({ id }) => id === picked.id) : undefined;
  const person = picked?.type === "person" ? bill.people.find(({ id }) => id === picked.id) : undefined;
  const money = (amount: number) => formatMoney(amount, bill.currency);
  const nameOf = (one: { name: string }) => one.name.trim() || t("this dish");

  const guests = bill.people.length;
  const mayAdd = ownPeople && editing && guests < mostPeople;
  const places = guests + (mayAdd ? 1 : 0);
  const isLong = long || places > MOST_AROUND || bill.dishes.length > MOST_IN_THE_MIDDLE;
  const angles = isLong ? [] : seats(places);
  const most = Math.max(1, ...served.plates.map((plate) => plate.total));

  const faces = () => [...(root.current?.querySelectorAll<HTMLButtonElement>(".plate-face") ?? [])];
  const lineOf = (dishId: string) => root.current?.querySelector<HTMLButtonElement>(`[data-dish="${dishId}"] button`);

  const pickDish = (id: string, byKeyboard: boolean) => {
    if (wasDragged()) return;
    if (person) return onChange(toggleShare(bill, id, person.id));
    if (picked?.id === id) return setPicked(null);
    setPicked({ type: "dish", id });
    // Whoever works with the keyboard goes on to the plates, and comes back with Escape.
    if (byKeyboard) faces()[0]?.focus();
  };
  const pressPlate = (id: string) => {
    if (dish) onChange(toggleShare(bill, dish.id, id));
    else setPicked(person?.id === id ? null : { type: "person", id });
  };
  const letGo = () => {
    if (dish) lineOf(dish.id)?.focus();
    setPicked(null);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && picked) {
      // Not the window around the table, only what is picked.
      event.preventDefault();
      event.stopPropagation();
      letGo();
      return;
    }
    if (event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) return;
    const digit = /^[1-9]$/.test(event.key) ? Number(event.key) - 1 : -1;
    if (dish && bill.people[digit]) {
      event.preventDefault();
      onChange(toggleShare(bill, dish.id, bill.people[digit].id));
    }
  };
  const alongPlates = (event: KeyboardEvent) => {
    // Around the table the keys go clockwise, in rows of plates they follow the direction of writing.
    const rows = getComputedStyle(event.currentTarget.closest(".plates") ?? event.currentTarget);
    const right = rows.display === "grid" && rows.direction === "rtl" ? -1 : 1;
    const step = { ArrowRight: right, ArrowDown: 1, ArrowLeft: -right, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const all = faces();
    const at = all.indexOf(event.currentTarget as HTMLButtonElement);
    all[(at + step + all.length) % all.length]?.focus();
  };

  const everyone = bill.people.map(({ id }) => id);
  const all = dish !== undefined && everyone.every((id) => dish.members.includes(id));
  const theirs = person && served.plates.find((plate) => plate.personId === person.id);
  const [first] = served.open;
  const carriedDish = drag && bill.dishes.find(({ id }) => id === drag.dishId);

  return (
    <div ref={root} className={`table ${isLong ? "table-long" : "table-round"}`} data-editing={editing || undefined} data-carrying={drag ? "" : undefined} data-seats={places} style={{ "--columns": plateColumns(places) } as CSSProperties} onKeyDown={onKeyDown}>
      <div className="cloth table-cloth" aria-hidden="true" />
      <ul className="plates" aria-label={t("People")}>
        {bill.people.map((one, i) => (
          <Plate
            key={one.id}
            person={one}
            place={i + 1}
            served={served.plates[i]}
            most={most}
            currency={bill.currency}
            angle={angles[i] ?? 0}
            choosing={dish && { dish: nameOf(dish), has: dish.members.includes(one.id) }}
            chosen={person?.id === one.id}
            over={drag?.over === one.id}
            onPress={() => pressPlate(one.id)}
            onKeyDown={alongPlates}
            onRename={ownPeople ? (name) => onChange({ ...bill, people: bill.people.map((other) => (other.id === one.id ? { ...other, name } : other)) }, `person ${one.id}`) : undefined}
            onRemove={ownPeople && editing && guests > 1 ? () => onChange(removePerson(bill, one.id)) : undefined}
          />
        ))}
        {mayAdd && (
          <li className="plate plate-free" style={{ "--angle": `${angles[guests] ?? 0}deg` } as CSSProperties}>
            <button type="button" className="plate-face" onClick={() => onChange({ ...bill, people: [...bill.people, { id: newId(), name: t("Person {number}", { number: guests + 1 }) }] })}>
              Add a person
            </button>
          </li>
        )}
      </ul>

      <div className="slip lit table-slip">
        {ownPeople && !editing && (
          <p className="slip-title display" data-user-content="">
            {bill.title}
          </p>
        )}
        {editing ? <DishFields bill={bill} onChange={onChange} withHead={ownPeople} /> : <Dishes bill={bill} served={served} picked={picked} dragged={drag?.dishId ?? null} onPickDish={pickDish} onGrab={grab} />}
        {theirs ? (
          <div className="extras">
            <span>Dishes</span>
            <span className="sum">{toFieldText(theirs.total - theirs.extra, currencyDecimals(bill.currency))}</span>
            <span>Tax and tip</span>
            <span className="sum">{toFieldText(theirs.extra, currencyDecimals(bill.currency))}</span>
            <span className="extras-total">Total</span>
            <span className="extras-total sum">{money(theirs.total)}</span>
          </div>
        ) : (
          <Extras bill={bill} onChange={onChange} />
        )}
        <div className="slip-say">
          <p role="status" data-open={!picked && served.open.length > 0 ? "" : undefined}>
            {dish
              ? t("Who had {dish}? Choose their plates.", { dish: nameOf(dish) })
              : person
                ? t("What did {name} have? Choose the dishes.", { name: person.name })
                : !bill.dishes.length
                  ? t("Write down what is on the bill.")
                  : served.open.length === 1
                    ? t("{dish} is still on the bill: {amount} with tax and tip.", { dish: nameOf(first), amount: money(served.openAmount) })
                    : served.open.length
                      ? plural(served.open.length, "{count} dish is still on the bill: {amount} with tax and tip.", "{count} dishes are still on the bill: {amount} with tax and tip.", { amount: money(served.openAmount) })
                      : t("Everything is on a plate, and the plates add up to {amount}.", { amount: money(served.total) })}
          </p>
          <div className="slip-do">
            {dish && (
              <button type="button" className="btn btn-small" aria-pressed={all} onClick={() => onChange(shareAmong(bill, dish.id, all ? [] : everyone))}>
                {all ? t("Nobody") : t("Everyone")}
              </button>
            )}
            {picked && (
              <button type="button" className="btn btn-small btn-main" onClick={letGo}>
                Done
              </button>
            )}
            {!picked && (
              <button type="button" className="text-button" onClick={() => onEditing(!editing)}>
                {editing ? t("Hand out the dishes") : t("Edit the bill")}
              </button>
            )}
          </div>
        </div>
      </div>

      {carriedDish &&
        createPortal(
          <div ref={carried} className="carried" aria-hidden="true">
            <span style={{ background: dishColour(bill.dishes.indexOf(carriedDish)) }} />
            <b data-user-content="">{nameOf(carriedDish)}</b>
          </div>,
          document.body,
        )}
    </div>
  );
}
