"use client";

import { Redo2, Trash2, Undo2 } from "lucide-react";
import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { useCommands, useHistory } from "@/kit";
import { CATEGORIES } from "@/lib/split/categories";
import { computeEntry, type Issue, type IssueCode } from "@/lib/split/compute";
import { FIRST_DAY, LAST_DAY } from "@/lib/split/dates";
import { type Draft, draftAmount, draftIssues, entryFromDraft, inCurrency, lastRate, likelyCategory, ruleOf } from "@/lib/split/draft";
import { CURRENCIES, convertMinor, currencyDecimals, formatMoney, parseRate } from "@/lib/split/money";
import { sampleField } from "@/lib/split/presentation";
import { EVERY } from "@/lib/split/repeat";
import type { EntryKind, Every, Group } from "@/lib/split/types";
import { MoneyInput } from "@/parts/amounts";
import { Dialog } from "@/parts/Dialog";
import { useLocale } from "@/use-locale";
import { Payers, TransferSides } from "./Payers";
import { SplitFields } from "./SplitFields";
import { EVERY_LABEL } from "./Understood";
import "./form.css";

const KINDS: readonly { id: EntryKind; label: string }[] = [
  { id: "expense", label: "Expense" },
  { id: "income", label: "Income / refund" },
  { id: "transfer", label: "Transfer" },
];
const TITLES: Record<EntryKind, () => string> = { expense: () => t("Add an expense"), income: () => t("Add income or a refund"), transfer: () => t("Record a transfer") };

/** What keeps the entry from being saved, next to the fields it is about. */
function Problem({ of }: { of: Issue | undefined }) {
  if (!of) return null;
  return (
    <p className="problem" data-problem="">
      {t(of.message)}
    </p>
  );
}

type Props = {
  group: Group;
  start: Draft;
  /** What is in it was typed before, and not saved yet. */
  restored: boolean;
  onTyped: (draft: Draft) => void;
  onSave: (draft: Draft, how: { forAll: boolean; another: boolean }) => void;
  onDelete: () => void;
  /** With what was typed, if anything was. */
  onClose: (typed: Draft | null) => void;
};

/** One form for everything that can stand on a slip. */
export function EntryForm({ group, start, restored, onTyped, onSave, onDelete, onClose }: Props) {
  useLocale();
  const id = useId();
  const line = useHistory<Draft>(start);
  const d = line.value;
  const changed = restored || d !== start;
  const [tried, setTried] = useState(false);
  const [forAll, setForAll] = useState(false);
  const body = useRef<HTMLFormElement>(null);
  const issues = useMemo(() => draftIssues(d, group), [d, group]);
  const result = useMemo(() => computeEntry(entryFromDraft(d, group), group), [d, group]);
  const rule = ruleOf(group, d.id);

  const tell = useRef(onTyped);
  useEffect(() => {
    tell.current = onTyped;
  });
  useEffect(() => {
    if (d !== start) tell.current(d);
  }, [d, start]);

  const set = (patch: Partial<Draft>, label?: string) => line.set((now) => ({ ...now, ...patch }), label);
  const issue = (...codes: IssueCode[]): Issue | undefined => (tried ? issues.find((one) => codes.includes(one.code)) : undefined);
  const save = (another: boolean) => {
    if (issues.length) {
      setTried(true);
      // The first thing that is missing comes into view, below or above.
      window.setTimeout(() => {
        const wrong = body.current?.querySelector<HTMLElement>("[data-problem]:not([hidden])");
        wrong?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      return;
    }
    onSave(d, { forAll, another });
  };

  useCommands([
    { id: "undo", title: t("Undo"), keys: "mod+z", run: line.undo, when: line.canUndo },
    { id: "redo", title: t("Redo"), keys: ["mod+shift+z", "mod+y"], run: line.redo, when: line.canRedo },
    { id: "save-entry", title: d.isNew ? t("Save") : t("Save changes"), keys: ["mod+s", "mod+enter"], run: () => save(false) },
  ]);

  const amount = draftAmount(d);
  const itemised = d.splitType === "itemized" && d.kind !== "transfer";
  const foreign = d.currency !== group.currency;
  const rate = parseRate(d.rate);
  const converted = foreign && rate ? convertMinor(amount, rate, currencyDecimals(d.currency), currencyDecimals(group.currency)) : null;

  return (
    <Dialog
      wide
      commands
      className="entry-dialog"
      title={d.isNew ? TITLES[d.kind]() : t("Edit entry")}
      onClose={() => onClose(changed ? d : null)}
      tools={
        <>
          <button type="button" className="icon-button" aria-label={t("Undo")} title={t("Undo")} disabled={!line.canUndo} onClick={line.undo}>
            <Undo2 size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <button type="button" className="icon-button" aria-label={t("Redo")} title={t("Redo")} disabled={!line.canRedo} onClick={line.redo}>
            <Redo2 size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </>
      }
      footer={
        <>
          <button type="button" className="btn btn-main" onClick={() => save(false)}>
            {d.isNew ? t("Save") : t("Save changes")}
          </button>
          {d.isNew && (
            <button type="button" className="btn" data-once="" onClick={() => save(true)}>
              Save and add another
            </button>
          )}
          {!d.isNew && (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              <Trash2 size={18} strokeWidth={2.2} aria-hidden="true" />
              <span>Delete</span>
            </button>
          )}
        </>
      }
    >
      <form
        ref={body}
        className="entry-form"
        data-itemised={itemised || undefined}
        noValidate
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          save(false);
        }}
      >
        {/* Enter saves from every field; the buttons that show it stand below. */}
        <button type="submit" hidden tabIndex={-1} />
        <fieldset className="form-kind">
          <legend className="visually-hidden">Type of entry</legend>
          <div className="segments">
            {KINDS.map((kind) => (
              <label key={kind.id}>
                <input type="radio" name={`${id}-kind`} checked={d.kind === kind.id} onChange={() => set({ kind: kind.id })} />
                <span>{t(kind.label)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="form-what">
          <div className="field">
            <label htmlFor={`${id}-what`}>{d.kind === "transfer" ? t("What for? (optional)") : t("What was it?")}</label>
            <input
              id={`${id}-what`}
              className="control form-big"
              value={sampleField(group.id, d.id, "description", d.description)}
              maxLength={200}
              data-autofocus={start.isNew && !start.description ? "" : undefined}
              autoComplete="off"
              placeholder={d.kind === "transfer" ? t("Repayment") : d.kind === "income" ? t("Deposit returned") : t("Dinner")}
              onChange={(event) => {
                const description = event.target.value;
                set(d.categoryChosen ? { description } : { description, category: likelyCategory(group, description) }, "what");
              }}
            />
          </div>
          <div className="form-money">
            <div className="field">
              <label htmlFor={`${id}-amount`}>{itemised ? t("Total of the bill") : t("How much?")}</label>
              {itemised ? (
                <output id={`${id}-amount`} className="form-total sum">
                  {formatMoney(amount, d.currency)}
                </output>
              ) : (
                <MoneyInput id={`${id}-amount`} className="control form-amount" value={d.amount} currency={d.currency} aria-invalid={Boolean(issue("amount")) || undefined} onValue={(value) => set({ amount: value }, "amount")} />
              )}
            </div>
            <div className="field form-currency">
              <label htmlFor={`${id}-currency`}>Currency</label>
              <select
                id={`${id}-currency`}
                className="control"
                value={d.currency}
                onChange={(event) => {
                  const currency = event.target.value;
                  line.set((now) => ({ ...inCurrency(now, currency), rate: lastRate(group, currency) }));
                }}
              >
                {!CURRENCIES.some((one) => one.code === d.currency) && <option value={d.currency}>{d.currency}</option>}
                {CURRENCIES.map((one) => (
                  <option key={one.code} value={one.code} title={t(one.name)}>
                    {one.code}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Problem of={issue("amount", "items-empty")} />
          {foreign && (
            <div className="form-rate">
              <div className="field">
                <label htmlFor={`${id}-rate`}>Exchange rate</label>
                <div className="rate-line" dir="ltr">
                  <span translate="no">1 {d.currency} =</span>
                  <input id={`${id}-rate`} className="control money" inputMode="decimal" autoComplete="off" value={d.rate} aria-invalid={Boolean(issue("rate")) || undefined} aria-describedby={`${id}-counts`} onChange={(event) => set({ rate: event.target.value }, "rate")} />
                  <span translate="no">{group.currency}</span>
                </div>
              </div>
              <p id={`${id}-counts`} className="hint" translate="no">
                {converted === null ? t("Type the rate you were charged. TabSplit does not look rates up.") : t("Counts as {amount} in the group.", { amount: formatMoney(converted, group.currency) })}
              </p>
              <Problem of={issue("rate")} />
            </div>
          )}
          <div className="two-fields">
            <div className="field">
              <label htmlFor={`${id}-date`}>Date</label>
              <input id={`${id}-date`} type="date" className="control" required min={FIRST_DAY} max={LAST_DAY} value={d.date} aria-invalid={Boolean(issue("date")) || undefined} onChange={(event) => set({ date: event.target.value }, "date")} />
            </div>
            {d.kind !== "transfer" && (
              <div className="field">
                <label htmlFor={`${id}-category`}>Category</label>
                <select id={`${id}-category`} className="control" value={d.category} onChange={(event) => set({ category: event.target.value, categoryChosen: true })}>
                  {CATEGORIES.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <Problem of={issue("date")} />
          {d.kind !== "transfer" && (
            <div className="two-fields">
              <div className="field">
                <label htmlFor={`${id}-every`}>Repeats</label>
                <select id={`${id}-every`} className="control" value={d.every} onChange={(event) => set({ every: event.target.value as Every | "" })}>
                  <option value="">Only this once</option>
                  {EVERY.map((every) => (
                    <option key={every} value={every}>
                      {t(EVERY_LABEL[every])}
                    </option>
                  ))}
                </select>
              </div>
              {d.every && (
                <div className="field">
                  <label htmlFor={`${id}-until`}>Until (optional)</label>
                  <input id={`${id}-until`} type="date" className="control" min={d.date} max={LAST_DAY} value={d.until} aria-invalid={Boolean(issue("until")) || undefined} onChange={(event) => set({ until: event.target.value }, "until")} />
                </div>
              )}
            </div>
          )}
          <Problem of={issue("until")} />
          {rule && d.every && (
            <label className="switch">
              <input type="checkbox" role="switch" checked={forAll} onChange={(event) => setForAll(event.target.checked)} />
              <span>
                <b>Change the ones to come as well</b>
                <span className="hint">Entries that are already there stay as they are.</span>
              </span>
            </label>
          )}
          <div className="field">
            <label htmlFor={`${id}-note`}>Note (optional)</label>
            <textarea id={`${id}-note`} className="control form-note" rows={1} maxLength={500} value={sampleField(group.id, d.id, "note", d.note)} onChange={(event) => set({ note: event.target.value }, "note")} />
          </div>
        </div>

        <div className="form-who">
          {d.kind === "transfer" ? (
            <TransferSides group={group} draft={d} set={set} problem={<Problem of={issue("no-payer", "no-participants", "transfer-same", "payers-sum", "split-sum")} />} />
          ) : (
            <>
              <Payers group={group} draft={d} amount={amount} set={set} problem={<Problem of={issue("no-payer", "payers-sum")} />} />
              <SplitFields group={group} draft={d} amount={amount} result={result} set={set} problem={<Problem of={issue("no-participants", "split-sum", "percent-sum", "items-unassigned", "items-sum", "unknown-member")} />} />
            </>
          )}
        </div>
      </form>
    </Dialog>
  );
}
