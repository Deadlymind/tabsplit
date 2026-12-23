"use client";

import { type ReactNode, useId, useMemo, useState } from "react";
import { locale, plural, t } from "@/i18n";
import { buildEntries, foreignCurrencies, guessPlan, type LeftReason, namesIn, type Plan, readDay, readTable, type Role, type Table } from "@/lib/split/csv-import";
import { newId } from "@/lib/split/ids";
import { CURRENCIES, formatMoney, parseRate, signedMoney } from "@/lib/split/money";
import { groupName } from "@/lib/split/presentation";
import { SAMPLE_GROUP_ID } from "@/lib/split/sample";
import type { Group } from "@/lib/split/types";
import { addEntries, addGroup, useGroup, useGroups } from "@/lib/store";
import { Dialog } from "@/parts/Dialog";
import { EntrySign, shortDay } from "@/parts/labels";
import { useLocale } from "@/use-locale";
import { likelyCurrency } from "./Look";
import { done, entryLine } from "./words";

const ROLES: readonly { id: Role; label: string }[] = [
  { id: "date", label: "Date" },
  { id: "description", label: "Description" },
  { id: "amount", label: "Amount" },
  { id: "currency", label: "Currency" },
  { id: "rate", label: "Exchange rate" },
  { id: "category", label: "Category" },
  { id: "payer", label: "Paid by" },
  { id: "people", label: "Shared by" },
  { id: "note", label: "Note" },
  { id: "type", label: "Type" },
];
const WHY: Record<LeftReason, () => string> = {
  total: () => t("a sum or an empty line"),
  day: () => t("the date cannot be read"),
  amount: () => t("the amount cannot be read, or is zero"),
  payer: () => t("nobody paid it"),
  people: () => t("nobody shares it"),
  rate: () => t("the exchange rate is missing"),
  sum: () => t("the parts do not add up to the amount"),
  nothing: () => t("nobody owes anything for it"),
  known: () => t("already in the group"),
};
/** Rows of the list to look at while choosing the columns, entries in the preview, and lines that are left out. */
const ROWS = 3;
const PREVIEW = 6;
const LEFT = 100;

type Props = {
  list: string;
  /** Of the file. */
  name: string;
  /** The group that is open. */
  into: string | null;
  onClose: () => void;
  onDone: (id: string) => void;
};

/** A list from another app or a spreadsheet. */
export default function ImportList(props: Props) {
  useLocale();
  const table = useMemo(() => readTable(props.list), [props.list]);
  if (table) return <Columns {...props} table={table} />;
  return (
    <Dialog
      title={t("There is no table in this file")}
      onClose={props.onClose}
      footer={
        <button type="button" className="btn btn-main" onClick={props.onClose}>
          Close
        </button>
      }
    >
      <p translate="no">
        <b>
          <bdi>{props.name.slice(0, 1)}</bdi>
        </b>
      </p>
      <p>Save the list as CSV in the other app or in your spreadsheet: one line for each expense, with a heading for each column. Then open that file here.</p>
    </Dialog>
  );
}

/** One question about the list, with two answers. */
function Ask<T extends string>({ legend, value, answers, onChange }: { legend: string; value: T; answers: readonly { id: T; label: ReactNode }[]; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      <div className="segments">
        {answers.map((answer) => (
          <label key={answer.id}>
            <input type="radio" name={id} checked={value === answer.id} onChange={() => onChange(answer.id)} />
            <span>{answer.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function CurrencyField({ label, value, onChange }: { label: string; value: string; onChange: (code: string) => void }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="control" value={value} onChange={(event) => onChange(event.target.value)}>
        {CURRENCIES.map(({ code, name }) => (
          <option key={code} value={code}>{`${code}, ${t(name)}`}</option>
        ))}
      </select>
    </div>
  );
}

/** What a column is used for: a role, a person, or nothing. */
const roleOf = (plan: Plan, column: number): string => {
  if (plan.persons.some((person) => person.column === column || person.share === column)) return "person";
  return ROLES.find(({ id }) => plan.roles[id] === column)?.id ?? "";
};

/** The plan after one column got another use. What it was used for before is free again. */
function withRole(plan: Plan, table: Table, column: number, use: string): Plan {
  const roles = Object.fromEntries(Object.entries(plan.roles).filter(([role, at]) => at !== column && role !== use)) as Plan["roles"];
  let persons = plan.persons.filter((person) => person.column !== column && person.share !== column);
  if (use === "person") persons = [...persons, { name: table.header[column] || t("Person {number}", { number: persons.length + 1 }), column }].sort((a, b) => a.column - b.column);
  else if (use) roles[use as Role] = column;
  const single = persons.filter((person) => person.share === undefined);
  // Columns in pairs and single ones do not go together.
  const meaning: Plan["meaning"] = !persons.length ? (roles.people === undefined ? "all" : "names") : plan.meaning === "paid-share" && !single.length ? "paid-share" : plan.meaning === "share" ? "share" : "net";
  return { ...plan, roles, meaning, persons: meaning === "paid-share" ? persons : single };
}

function Columns({ table, name, into, onClose, onDone }: Props & { table: Table }) {
  const lang = useLocale();
  const id = useId();
  const groups = useGroups();
  // Nobody means the sample when they bring a list of their own.
  const [target, setTarget] = useState(into && into !== SAMPLE_GROUP_ID ? into : "");
  const own = useGroup(target || null);
  const [title, setTitle] = useState(() => name.replace(/\.[^.]+$/, "").slice(0, 80));
  const [plan, setPlan] = useState<Plan>(() => guessPlan(table, { members: own?.members ?? [], currency: own?.currency ?? likelyCurrency(navigator.language) }));
  const [homeCurrency, setHomeCurrency] = useState(plan.currency);
  const [people, setPeople] = useState<Record<string, string>>({});
  const [rates, setRates] = useState<Record<string, string>>({});
  const [again, setAgain] = useState(false);

  const base = useMemo<Pick<Group, "members" | "currency" | "entries">>(() => own ?? { members: [], currency: homeCurrency, entries: [] }, [own, homeCurrency]);
  const names = useMemo(() => namesIn(table, plan), [table, plan]);
  const foreign = useMemo(() => foreignCurrencies(table, plan, base.currency), [table, plan, base.currency]);
  const result = useMemo(() => {
    const known = Object.fromEntries(Object.entries(rates).flatMap(([code, text]) => (parseRate(text) ? [[code, parseRate(text) as number]] : [])));
    const chosen = own ? Object.fromEntries(Object.entries(people).filter(([, member]) => own.members.some((one) => one.id === member))) : {};
    return buildEntries(table, plan, base, { people: chosen, rates: known, again });
  }, [table, plan, base, own, people, rates, again]);
  const preview: Group = { id: "", name: "", emoji: "", color: "", deleted: {}, createdAt: 0, updatedAt: 0, currency: base.currency, members: result.members, entries: result.entries };
  const known = result.left.filter((line) => line.why === "known").length;
  const unsure = plan.dayUnsure && plan.roles.date !== undefined ? table.rows.map((row) => row.cells[plan.roles.date as number]).find((cell) => readDay(cell, true)?.unsure) : undefined;
  const count = result.entries.length;
  const label = plural(count, "Add {count} entry", "Add {count} entries");
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  // A list that does not name its currency goes along with the group, until another one is chosen for it.
  const follow = (currency: string) => {
    if (plan.roles.currency === undefined && plan.currency === base.currency) setPlan({ ...plan, currency });
  };

  const add = () => {
    if (!count) return;
    const words = plural(count, "{count} entry added", "{count} entries added");
    let to = target;
    if (own) {
      addEntries(own.id, result.entries, result.members.slice(own.members.length), () => words);
    } else {
      const now = Date.now();
      to = addGroup({ id: newId(), name: title.trim() || t("Untitled group"), currency: base.currency, emoji: "🧾", color: "coral", members: result.members, entries: result.entries, deleted: {}, createdAt: now, updatedAt: now }).id;
    }
    done(words);
    onDone(to);
  };

  return (
    <Dialog
      wide
      className="list-dialog"
      title={t("Bring in a list")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-main" disabled={!count} aria-describedby={count ? undefined : `${id}-none`} onClick={add}>
            {count ? label : t("Add the entries")}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      <div className="list-into">
        <div className="field">
          <label htmlFor={`${id}-into`}>Put it into</label>
          <select
            id={`${id}-into`}
            className="control"
            value={target}
            onChange={(event) => {
              const to = event.target.value;
              follow(groups.find((group) => group.id === to)?.currency ?? homeCurrency);
              setTarget(to);
            }}
          >
            <option value="">A new group</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id} translate="no">
                {`${group.emoji} ${groupName(group)}`}
              </option>
            ))}
          </select>
        </div>
        {!own && (
          <>
            <div className="field">
              <label htmlFor={`${id}-title`}>What is it called?</label>
              <input id={`${id}-title`} className="control" value={title} maxLength={80} autoComplete="off" onChange={(event) => setTitle(event.target.value)} />
            </div>
            <CurrencyField
              label={t("Currency of the group")}
              value={homeCurrency}
              onChange={(currency) => {
                follow(currency);
                setHomeCurrency(currency);
              }}
            />
          </>
        )}
      </div>

      <section>
        <h3>What the columns hold</h3>
        <div className="list-table" tabIndex={0} role="region" aria-label={t("What the columns hold")}>
          <table>
            <thead>
              <tr>
                {table.header.map((head, column) => (
                  <th key={column} scope="col" data-used={roleOf(plan, column) ? "" : undefined}>
                    <span data-user-content="">{head || String.fromCodePoint(65 + (column % 26))}</span>
                    <select className="control" aria-label={t("What the column {name} holds", { name: head || String(column + 1) })} value={roleOf(plan, column)} onChange={(event) => setPlan(withRole(plan, table, column, event.target.value))}>
                      <option value="">Not used</option>
                      {ROLES.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.label}
                        </option>
                      ))}
                      <option value="person">A person</option>
                    </select>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody data-user-content="">
              {table.rows.slice(0, ROWS).map((row) => (
                <tr key={row.line}>
                  {row.cells.map((cell, column) => (
                    <td key={column} data-used={roleOf(plan, column) ? "" : undefined}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="list-asks">
        {(plan.meaning === "net" || plan.meaning === "share") && (
          <Ask
            legend={t("What stands in the columns of the people?")}
            value={plan.meaning}
            answers={[
              { id: "net", label: t("What each one gets (+) or owes (−)") },
              { id: "share", label: t("The share of each one") },
            ]}
            onChange={(meaning) => setPlan({ ...plan, meaning })}
          />
        )}
        {unsure && (
          <Ask
            legend={t("Which day is {date}?", { date: unsure })}
            value={plan.dayFirst ? "day" : "month"}
            answers={[
              { id: "day", label: shortDay(readDay(unsure, true)?.day ?? "", lang) },
              { id: "month", label: shortDay(readDay(unsure, false)?.day ?? "", lang) },
            ]}
            onChange={(first) => setPlan({ ...plan, dayFirst: first === "day" })}
          />
        )}
        <Ask
          legend={t("How are the numbers written?")}
          value={plan.mark}
          answers={[
            { id: ".", label: <span translate="no">1,234.50</span> },
            { id: ",", label: <span translate="no">1.234,50</span> },
          ]}
          onChange={(mark) => setPlan({ ...plan, mark })}
        />
        {plan.roles.currency === undefined && <CurrencyField label={t("Currency of the list")} value={plan.currency} onChange={(currency) => setPlan({ ...plan, currency })} />}
        {foreign.map((code) => (
          <div key={code} className="field">
            <label htmlFor={`${id}-${code}`}>{t("Exchange rate for {currency}", { currency: code })}</label>
            <div className="rate-line" dir="ltr">
              <span translate="no">1 {code} =</span>
              <input id={`${id}-${code}`} className="control money" inputMode="decimal" autoComplete="off" value={rates[code] ?? ""} onChange={(event) => setRates({ ...rates, [code]: event.target.value })} />
              <span translate="no">{base.currency}</span>
            </div>
          </div>
        ))}
      </div>

      {own && names.length > 0 && (
        <section>
          <h3>Who is who</h3>
          <ul className="list-people">
            {names.map((one, i) => (
              <li key={one}>
                <label htmlFor={`${id}-who-${i}`} data-user-content="">
                  {one}
                </label>
                <select id={`${id}-who-${i}`} className="control" value={people[one] ?? own.members.find((member) => same(member.name, one))?.id ?? ""} onChange={(event) => setPeople({ ...people, [one]: event.target.value })}>
                  {/* The same name is the same person: two of them would be hard to tell apart. */}
                  {!own.members.some((member) => same(member.name, one)) && <option value="">A new person</option>}
                  {own.members.map((member) => (
                    <option key={member.id} value={member.id} translate="no">
                      {member.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-live="polite">
        <h3>What will be added</h3>
        {count === 0 ? (
          <p id={`${id}-none`} className="problem">
            {known ? t("Every line that can be read is already in the group.") : t("No line can be read yet. Choose the columns with the date, the amount and who paid.")}
          </p>
        ) : (
          <ul className="list-preview">
            {result.entries.slice(0, PREVIEW).map((entry) => (
              <li key={entry.id}>
                <EntrySign entry={entry} size={34} />
                <span className="entry-what">
                  <b data-user-content="">{entry.description}</b>
                  <span translate="no">
                    {shortDay(entry.date, lang)}, {entryLine(entry, preview)}
                  </span>
                </span>
                <b className="sum">{entry.kind === "income" ? signedMoney(-entry.amount, entry.currency) : formatMoney(entry.amount, entry.currency)}</b>
              </li>
            ))}
          </ul>
        )}
        {count > PREVIEW && <p className="hint">{t("and {count} more", { count: (count - PREVIEW).toLocaleString(locale()) })}</p>}
        {result.left.length > 0 && (
          <details className="list-left">
            <summary translate="no">{plural(result.left.length, "{count} line is left out", "{count} lines are left out")}</summary>
            <ul>
              {result.left.slice(0, LEFT).map((line) => (
                <li key={line.line} translate="no">
                  <span>{t("Line {number}", { number: line.line.toLocaleString(locale()) })}</span> <span>{line.text}</span> <b>{WHY[line.why]()}</b>
                </li>
              ))}
            </ul>
            {result.left.length > LEFT && <p className="hint">{t("and {count} more", { count: (result.left.length - LEFT).toLocaleString(locale()) })}</p>}
          </details>
        )}
        {(known > 0 || again) && (
          <label className="switch">
            <input type="checkbox" role="switch" checked={again} onChange={(event) => setAgain(event.target.checked)} />
            <span>
              <b>Add lines again that are already in the group</b>
            </span>
          </label>
        )}
      </section>
    </Dialog>
  );
}
