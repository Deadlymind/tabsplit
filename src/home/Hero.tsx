"use client";

import { Redo2, RotateCcw, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { toast, useCommands, useHistory } from "@/kit";
import { APP_PATH } from "@/lib/site";
import { type Bill, billTotal, groupFromBill, serve, shareAmong } from "@/lib/split/bill";
import { today } from "@/lib/split/ids";
import { MOST_MONEY } from "@/lib/split/money";
import { addGroup } from "@/lib/store";
import { useKept } from "@/lib/use-kept";
import { BillTable } from "@/table/BillTable";
import { useLocale } from "@/use-locale";
import { billInLanguage, billToKeep, SAMPLE_BILL } from "./sample-bill";

/** The table on the front page: a real one, that can go on as a group. */
export function Hero() {
  const router = useRouter();
  const lang = useLocale();
  const line = useHistory<Bill>(SAMPLE_BILL);
  const [editing, setEditing] = useState(false);
  const bill = useMemo(() => billInLanguage(line.value, lang), [line.value, lang]);
  const change = (next: Bill, label?: string) => line.set(billToKeep(next, lang), label);
  const changed = line.value !== SAMPLE_BILL;
  const draft = useKept<Bill>("tabsplit.table", changed ? line.value : null, line.reset);

  const layAgain = () => {
    line.set(SAMPLE_BILL);
    setEditing(false);
    void draft.forget();
  };
  const keep = () => {
    const [open] = serve(bill).open;
    if (open) {
      const everyone = bill.people.map((person) => person.id);
      toast(t("Nobody has claimed {dish} yet.", { dish: open.name.trim() || t("this dish") }), {
        id: "table",
        action: { label: t("Share it between everyone"), onClick: () => change(serve(bill).open.reduce((next, dish) => shareAmong(next, dish.id, everyone), bill)) },
      });
      return;
    }
    if (billTotal(bill) === 0) {
      toast(t("Write down what is on the bill first."), { id: "table" });
      return;
    }
    if (billTotal(bill) > MOST_MONEY) {
      toast(t("This amount is too large to save."), { id: "table" });
      return;
    }
    const people = bill.people.map((person, i) => ({ ...person, name: person.name.trim() || t("Person {number}", { number: i + 1 }) }));
    const title = bill.title.trim() || t("Dinner");
    const group = addGroup(groupFromBill({ ...bill, title, people }, { name: title, emoji: "🍕", color: "coral" }, today()));
    void draft.forget();
    const payer = people.find(({ id }) => id === bill.payerId) ?? people[0];
    toast.success(t("{name} created", { name: title }), { id: "table", duration: 9000, description: t("{name} is noted as the one who paid. If it was someone else, change that in the entry.", { name: payer.name }) });
    router.push(`${APP_PATH}?g=${encodeURIComponent(group.id)}`);
  };

  useCommands([
    { id: "undo", title: t("Undo"), keys: "mod+z", run: line.undo, when: line.canUndo },
    { id: "redo", title: t("Redo"), keys: ["mod+shift+z", "mod+y"], run: line.redo, when: line.canRedo },
    { id: "edit-bill", title: editing ? t("Hand out the dishes") : t("Edit the bill"), run: () => setEditing(!editing) },
    { id: "keep-table", title: t("Keep this table as a group"), keys: "mod+s", run: keep },
    { id: "lay-again", title: t("Lay the table again"), run: layAgain, when: changed },
  ]);

  return (
    <section className="hero">
      <div className="hero-text">
        <h1>Who had the tiramisu?</h1>
        <Link href={`${APP_PATH}?new=1`} className="btn btn-main btn-big">
          Start a group
        </Link>
        <p className="lead">Drag it onto a plate, or choose it and then everyone who had some. Shared dishes split themselves, and tax and tip follow what each of you ate.</p>
      </div>
      <div className="hero-table">
        <BillTable bill={bill} onChange={change} ownPeople editing={editing} onEditing={setEditing} mostPeople={12} />
      </div>
      <div className="hero-tools">
        <button type="button" className="btn" data-once="" onClick={keep}>
          Keep this table as a group
        </button>
        <div role="group" aria-label={t("Changes")}>
          <button type="button" className="icon-button" aria-label={t("Undo")} title={t("Undo")} disabled={!line.canUndo} onClick={line.undo}>
            <Undo2 size={21} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={t("Redo")} title={t("Redo")} disabled={!line.canRedo} onClick={line.redo}>
            <Redo2 size={21} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={t("Lay the table again")} title={t("Lay the table again")} disabled={!changed} onClick={layAgain}>
            <RotateCcw size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
}
