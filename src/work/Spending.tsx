"use client";

import { Target } from "lucide-react";
import { type CSSProperties, type ReactNode, useId, useMemo, useState } from "react";
import { t } from "@/i18n";
import { type BudgetState, budgetStates, usualPeriod } from "@/lib/split/budget";
import { CATEGORIES, categoryOf } from "@/lib/split/categories";
import { today } from "@/lib/split/ids";
import { formatMoney } from "@/lib/split/money";
import { entryCount, peopleCount } from "@/lib/split/presentation";
import type { CategoryTotal, MonthTotal, Stats } from "@/lib/split/stats";
import type { Budget, Group } from "@/lib/split/types";
import { setBudget } from "@/lib/store";
import { MoneyInput } from "@/parts/amounts";
import { Dialog } from "@/parts/Dialog";
import { EntrySign, monthLabel } from "@/parts/labels";
import { useLocale } from "@/use-locale";
import { done } from "./words";

/** The categories as the food on one large plate. */
function Platter({ stats, currency }: { stats: Stats; currency: string }) {
  const spent = stats.byCategory.filter((one) => one.total > 0);
  const total = spent.reduce((sum, one) => sum + one.total, 0);
  const gap = spent.length > 1 ? 0.8 : 0;
  // Each piece begins where the one before it ends.
  const pieces = spent.map((one, i) => ({ ...one, from: (spent.slice(0, i).reduce((sum, before) => sum + before.total, 0) / total) * 100 }));
  return (
    <div className="platter lit">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        {pieces.map(({ category, total: amount, from }) => {
          const shown = Math.max(0.5, (amount / total) * 100 - gap);
          return <circle key={category} cx="50" cy="50" r="37" pathLength={100} fill="none" strokeWidth="16" style={{ stroke: categoryOf(category).color, strokeDasharray: `${shown} ${100 - shown}`, strokeDashoffset: -from }} />;
        })}
      </svg>
      <p>
        <span>Total spent</span> <b className="sum">{formatMoney(stats.total, currency)}</b>
      </p>
    </div>
  );
}

/** How far a budget is used up, as a bar and in words. */
function BudgetLine({ state, currency, part }: { state: BudgetState; currency: string; part: ReactNode }) {
  const amounts = { spent: formatMoney(state.spent, currency), budget: formatMoney(state.amount, currency) };
  const over = state.left < 0;
  return (
    <div className="budget" data-over={over || undefined}>
      <div className="category-bar">
        <span className="budget-bar" aria-hidden="true">
          <span style={{ inlineSize: `${Math.min(100, Math.max(0, (state.spent / state.amount) * 100))}%` }} />
        </span>
        {part}
      </div>
      <p>
        <span>{state.per === "month" ? t("{spent} of {budget} this month", amounts) : t("{spent} of {budget} for the whole group", amounts)}</span>{" "}
        <b>{over ? t("{amount} too much", { amount: formatMoney(-state.left, currency) }) : t("{amount} left", { amount: formatMoney(state.left, currency) })}</b>
      </p>
    </div>
  );
}

function BudgetDialog({ group, start, onClose }: { group: Group; start: string; onClose: () => void }) {
  useLocale();
  const id = useId();
  const [category, setCategory] = useState(start);
  const kept = group.budgets?.[category];
  const [own, setOwn] = useState<Partial<Budget>>({});
  const [tried, setTried] = useState(false);
  const budget: Budget = { amount: 0, per: usualPeriod(group), ...kept, ...own };
  const label = t(categoryOf(category).label);
  const save = () => {
    if (budget.amount <= 0) return setTried(true);
    setBudget(group.id, category, budget);
    done(t("Budget for {category} saved", { category: label }));
    onClose();
  };
  return (
    <Dialog
      title={kept ? t("Change the budget") : t("Set a budget")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-main" onClick={save}>
            Save the budget
          </button>
          {kept && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setBudget(group.id, category, null);
                done(t("Budget for {category} removed", { category: label }));
                onClose();
              }}
            >
              Remove the budget
            </button>
          )}
        </>
      }
    >
      <div className="two-fields">
        <div className="field">
          <label htmlFor={`${id}-category`}>Category</label>
          <select id={`${id}-category`} className="control" value={category} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((one) => (
              <option key={one.id} value={one.id}>
                {one.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-amount`}>{t("At most, in {currency}", { currency: group.currency })}</label>
          <MoneyInput id={`${id}-amount`} value={budget.amount} currency={group.currency} aria-invalid={(tried && budget.amount <= 0) || undefined} aria-describedby={`${id}-problem`} onValue={(amount) => setOwn({ ...own, amount })} onKeyDown={(event) => event.key === "Enter" && save()} />
          <p id={`${id}-problem`} className="problem" hidden={!tried || budget.amount > 0}>
            Enter an amount greater than zero.
          </p>
        </div>
      </div>
      <fieldset className="field">
        <legend>Counted</legend>
        <div className="segments">
          <label>
            <input type="radio" name={`${id}-per`} checked={budget.per === "month"} onChange={() => setOwn({ ...own, per: "month" })} />
            <span>Every month anew</span>
          </label>
          <label>
            <input type="radio" name={`${id}-per`} checked={budget.per === "group"} onChange={() => setOwn({ ...own, per: "group" })} />
            <span>For the whole group</span>
          </label>
        </div>
      </fieldset>
    </Dialog>
  );
}

function Categories({ group, stats, onBudget }: { group: Group; stats: Stats; onBudget: (category: string) => void }) {
  const lang = useLocale();
  const { currency } = group;
  const month = today().slice(0, 7);
  const budgets = new Map(budgetStates(group, month).map((state) => [state.category, state]));
  const spent = new Set(stats.byCategory.map((one) => one.category));
  const rows: CategoryTotal[] = [...stats.byCategory, ...[...budgets.keys()].filter((category) => !spent.has(category)).map((category) => ({ category, total: 0, count: 0 }))];
  const most = Math.max(1, ...rows.map((row) => Math.abs(row.total)));
  return (
    <ul className="categories">
      {rows.map(({ category, total }) => {
        const { label, color } = categoryOf(category);
        const budget = budgets.get(category);
        // Less than one in a hundred is not nothing.
        const share = stats.total > 0 && total > 0 ? total / stats.total : 0;
        const part = share > 0 && <span className="muted">{share.toLocaleString(lang, { style: "percent", ...(share < 0.01 ? { maximumSignificantDigits: 1 } : { maximumFractionDigits: 0 }) })}</span>;
        return (
          <li key={category} style={{ "--sign": color } as CSSProperties}>
            <EntrySign entry={{ kind: "expense", category }} />
            <div>
              <div className="category-line">
                <b>{t(label)}</b> <span className="sum">{formatMoney(total, currency)}</span>
              </div>
              {budget ? (
                <BudgetLine state={budget} currency={currency} part={part} />
              ) : (
                <div className="category-bar">
                  <span className="bar" aria-hidden="true">
                    <span style={{ inlineSize: `${(Math.abs(total) / most) * 100}%` }} />
                  </span>
                  {part}
                </div>
              )}
            </div>
            <button type="button" className="icon-button" aria-label={budget ? t("Change the budget for {category}", { category: t(label) }) : t("Set a budget for {category}", { category: t(label) })} title={budget ? t("Change the budget") : t("Set a budget")} onClick={() => onBudget(category)}>
              <Target size={20} strokeWidth={2.1} aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function People({ group, stats }: { group: Group; stats: Stats }) {
  const most = Math.max(1, ...stats.byMember.flatMap((one) => [Math.abs(one.paid), Math.abs(one.share)]));
  const bar = (label: string, amount: number, kind: string) => (
    <div className="person-bar" data-kind={kind}>
      <span>{label}</span>
      <span className="bar" aria-hidden="true">
        <span style={{ inlineSize: `${(Math.abs(amount) / most) * 100}%` }} />
      </span>
      <span className="sum">{formatMoney(amount, group.currency)}</span>
    </div>
  );
  return (
    <ul className="person-bars">
      {stats.byMember.map(({ memberId, paid, share }) => (
        <li key={memberId}>
          <b data-user-content="">{group.members.find((member) => member.id === memberId)?.name}</b>
          {bar(t("Paid"), paid, "paid")}
          {bar(t("Share"), share, "share")}
        </li>
      ))}
    </ul>
  );
}

function Months({ months, currency, stats }: { months: MonthTotal[]; currency: string; stats: Stats }) {
  const lang = useLocale();
  const most = Math.max(1, ...months.map((month) => Math.abs(month.total)));
  const top = ({ byCategory }: MonthTotal) => Object.entries(byCategory).sort((a, b) => b[1] - a[1])[0]?.[0];
  return (
    <div className="months-frame" tabIndex={0} role="region" aria-label={t("Month by month")}>
      <table className="months">
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col" className="months-chart">
              <span className="visually-hidden">Spent</span>
            </th>
            <th scope="col">Spent</th>
            <th scope="col" className="months-count">
              Entries
            </th>
            <th scope="col">Top category</th>
          </tr>
        </thead>
        <tbody>
          {[...months].reverse().map((month) => {
            const category = top(month);
            return (
              <tr key={month.month}>
                <th scope="row" translate="no">
                  {monthLabel(month.month, lang, "short")}
                  <span className="months-under">{entryCount(month.count)}</span>
                </th>
                <td className="months-chart" aria-hidden="true">
                  <span style={{ inlineSize: `${(Math.abs(month.total) / most) * 100}%` }}>
                    {Object.entries(month.byCategory)
                      .filter(([, amount]) => amount > 0)
                      .sort((a, b) => b[1] - a[1])
                      .map(([one, amount]) => (
                        <span key={one} title={t(categoryOf(one).label)} style={{ flexGrow: amount, background: categoryOf(one).color }} />
                      ))}
                  </span>
                </td>
                <td className="sum">{formatMoney(month.total, currency)}</td>
                <td className="months-count">{month.count.toLocaleString(lang)}</td>
                <td>{category ? t(categoryOf(category).label) : "–"}</td>
              </tr>
            );
          })}
        </tbody>
        {months.length > 1 && (
          <tfoot>
            <tr>
              <th scope="row">Total</th>
              <td className="months-chart" />
              <td className="sum">{formatMoney(stats.total, currency)}</td>
              <td className="months-count">{stats.count.toLocaleString(lang)}</td>
              <td />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

export function Spending({ group, stats }: { group: Group; stats: Stats }) {
  const lang = useLocale();
  const [budgeting, setBudgeting] = useState<string | null>(null);
  const each = useMemo(() => (group.members.length ? Math.round(stats.total / group.members.length) : 0), [group.members.length, stats.total]);
  const free = CATEGORIES.find((category) => !group.budgets?.[category.id])?.id ?? CATEGORIES[0].id;
  if (stats.count === 0)
    return (
      <>
        <div className="empty">
          <h2>Nothing spent yet</h2>
          <p>Totals and charts appear once the group has expenses.</p>
          <button type="button" className="btn" onClick={() => setBudgeting(free)}>
            Set a budget
          </button>
        </div>
        {Object.keys(group.budgets ?? {}).length > 0 && <Categories group={group} stats={stats} onBudget={setBudgeting} />}
        {budgeting && <BudgetDialog group={group} start={budgeting} onClose={() => setBudgeting(null)} />}
      </>
    );
  return (
    <div className="spending">
      <section className="spending-plate">
        <Platter stats={stats} currency={group.currency} />
        <p>
          <span translate="no">{t("On average {amount} for each of {people}.", { amount: formatMoney(each, group.currency), people: peopleCount(group.members.length) })}</span>{" "}
          <span translate="no">{t("Expenses and refunds: {count}", { count: stats.count.toLocaleString(lang) })}</span>
        </p>
        <p className="hint">Expenses minus refunds. Transfers between members are not spending.</p>
      </section>
      <section className="spending-categories">
        <div className="section-head">
          <h2>By category</h2>
          <button type="button" className="btn btn-small" onClick={() => setBudgeting(free)}>
            Set a budget
          </button>
        </div>
        <Categories group={group} stats={stats} onBudget={setBudgeting} />
      </section>
      <section className="spending-people">
        <h2>By person</h2>
        <p className="hint">What each person paid, next to their share of the spending.</p>
        <People group={group} stats={stats} />
      </section>
      <section className="spending-months">
        <h2>Month by month</h2>
        <Months months={stats.byMonth} currency={group.currency} stats={stats} />
      </section>
      {budgeting && <BudgetDialog group={group} start={budgeting} onClose={() => setBudgeting(null)} />}
    </div>
  );
}
