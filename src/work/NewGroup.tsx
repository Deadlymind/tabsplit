"use client";

import { Plus, X } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { newId } from "@/lib/split/ids";
import type { Member } from "@/lib/split/types";
import { createGroup } from "@/lib/store";
import { useKept } from "@/lib/use-kept";
import { goTo } from "@/lib/use-url";
import { MOST_AROUND, seats } from "@/table/seats";
import { useLocale } from "@/use-locale";
import { newGroupDraft } from "./files";
import { Look, likelyCurrency, type LookOf } from "./Look";
import { done } from "./words";
import "@/table/table.css";

/** A place is one more than there are names, so there is always an empty plate to write on. */
const MOST_PEOPLE = 60;
const empty = (): Member => ({ id: newId(), name: "" });
type Laid = { look: LookOf; people: Member[] };
const bare = (): Laid => ({ look: { name: "", emoji: "🧾", color: "coral", currency: likelyCurrency(navigator.language) }, people: [empty(), empty(), empty()] });

/** Laying the table: a name on each plate, a cloth, and the group is there. */
export function NewGroup() {
  useLocale();
  const [laid, setLaid] = useState<Laid>(bare);
  const { look, people } = laid;
  const setPeople = (next: Member[]) => setLaid((now) => ({ ...now, people: next }));
  const [tried, setTried] = useState(false);
  const plates = useRef<HTMLUListElement>(null);

  const named = people.filter((one) => one.name.trim());
  const begun = named.length > 0 || look.name.trim() !== "";
  // Names that are typed are still there after a look at another page.
  const draft = useKept<Laid>(newGroupDraft, useMemo(() => (begun ? laid : null), [begun, laid]), setLaid);
  const plain = (name: string) => name.trim().toLocaleLowerCase();
  const twice = named.find((one, i) => named.some((other, j) => j < i && plain(other.name) === plain(one.name)));
  const problem = twice ? t("There are two people called {name}. Give one of them a longer name.", { name: twice.name.trim() }) : named.length < 2 ? t("Write at least two names, one on each plate.") : null;

  const rename = (id: string, name: string) => setPeople(people.map((one) => (one.id === id ? { ...one, name } : one)));
  /** The new plate is there and has the focus before the next key is pressed, however quickly that is. */
  const add = () => {
    if (people.length >= MOST_PEOPLE) return;
    flushSync(() => setPeople([...people, empty()]));
    [...(plates.current?.querySelectorAll("input") ?? [])].at(-1)?.focus();
  };
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key === "Enter" && people[index].name.trim()) {
      event.preventDefault();
      const next = plates.current?.querySelectorAll("input")[index + 1];
      if (next) next.focus();
      else add();
    }
  };
  const lay = () => {
    setTried(true);
    if (problem) {
      const free = people.findIndex((one) => (twice ? one.id === twice.id : !one.name.trim()));
      plates.current?.querySelectorAll("input")[Math.max(0, free)]?.focus();
      return;
    }
    const group = createGroup({ ...look, members: named.map((one) => one.name.trim()) });
    void draft.forget();
    goTo({ g: group.id }, { replace: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    done(t("{name} created", { name: group.name }));
  };

  const clear = () => {
    setLaid(bare());
    setTried(false);
    toast(t("The plates are empty again."), { id: "done", action: { label: t("Undo"), onClick: () => setLaid(laid) } });
    plates.current?.querySelector("input")?.focus();
  };

  const places = people.length + 1;
  const round = places <= MOST_AROUND;
  const angles = round ? seats(places) : [];
  return (
    <form
      className="wrap new-group"
      onSubmit={(event) => {
        event.preventDefault();
        lay();
      }}
    >
      <div className="new-head">
        <h1>Start a group</h1>
        <p className="lead">For a trip, a flat or one long evening. Names are all it takes: nobody has to sign up.</p>
      </div>
      <div className={`table ${round ? "table-round" : "table-long"} new-table`} data-seats={places} style={{ "--columns": 3, "--columns-wide": 5 } as CSSProperties}>
        <div className={`cloth cloth-${look.color} table-cloth`} aria-hidden="true" />
        <ul className="plates" ref={plates} aria-label={t("People")}>
          {people.map((one, i) => (
            <li key={one.id} className="plate lit new-plate" data-named={one.name.trim() ? "" : undefined} style={{ "--angle": `${angles[i] ?? 0}deg` } as CSSProperties}>
              <div className="plate-text">
                <input className="plate-name" dir="auto" value={one.name} maxLength={60} autoComplete="off" spellCheck={false} enterKeyHint="next" placeholder={t("Who?")} aria-label={t("Name of person {number}", { number: i + 1 })} onChange={(event) => rename(one.id, event.target.value)} onKeyDown={(event) => onKeyDown(event, i)} />
              </div>
              {people.length > 2 && (
                <button type="button" className="plate-remove" aria-label={t("Remove {name}", { name: one.name.trim() || t("Person {number}", { number: i + 1 }) })} onClick={() => setPeople(people.filter((other) => other.id !== one.id))}>
                  <X size={16} strokeWidth={2.6} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
          <li className="plate plate-free" style={{ "--angle": `${angles[people.length] ?? 0}deg` } as CSSProperties}>
            <button type="button" className="plate-face" aria-label={t("Add a person")} title={t("Add a person")} data-once="" onClick={add}>
              <Plus size={26} strokeWidth={2.6} aria-hidden="true" />
              <span aria-hidden="true">Add a person</span>
            </button>
          </li>
        </ul>
        <div className="new-sign" aria-hidden="true">
          <span>{look.emoji}</span>
        </div>
      </div>
      <p className="problem" role="alert">
        {tried && problem}
      </p>
      <Look value={look} onChange={(patch) => setLaid({ ...laid, look: { ...look, ...patch } })} />
      <div className="new-start">
        <button type="submit" className="btn btn-main btn-big">
          Start the group
        </button>
        {begun && (
          <button type="button" className="btn btn-big" onClick={clear}>
            Clear the plates
          </button>
        )}
      </div>
    </form>
  );
}
