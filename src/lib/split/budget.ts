import { sameFigures } from "./money";
import { computeStats } from "./stats";
import type { Budget, Entry, Group } from "./types";

export type BudgetState = Budget & {
  category: string;
  spent: number;
  /** Negative when more was spent than planned. */
  left: number;
};

/** Where each budget stands. Monthly ones count the given month ("2026-12"), the others everything. */
export function budgetStates(group: Group, month: string): BudgetState[] {
  const budgets = Object.entries(group.budgets ?? {});
  if (!budgets.length) return [];
  const spent = (entries: Entry[]) => new Map(computeStats(group, entries).byCategory.map((one) => [one.category, one.total]));
  const all = spent(group.entries);
  const inMonth = spent(group.entries.filter((entry) => entry.date.startsWith(month)));
  return budgets.map(([category, budget]) => {
    const sum = (budget.per === "month" ? inMonth : all).get(category) ?? 0;
    return { ...budget, category, spent: sum, left: budget.amount - sum };
  });
}

/** A group without entries can still change its currency. A budget of 300.00 is then one of 300, not of 30,000. */
export function withCurrency(group: Group, currency: string): Group {
  const budgets = group.budgets && Object.fromEntries(Object.entries(group.budgets).map(([category, budget]) => [category, { ...budget, amount: sameFigures(budget.amount, group.currency, currency) }]));
  return { ...group, currency, ...(budgets && { budgets }) };
}

/** A group whose entries lie in more than one month, or that repeats something, is a household more than a trip. */
export function usualPeriod(group: Group): Budget["per"] {
  const months = new Set(group.entries.map((entry) => entry.date.slice(0, 7)));
  return group.repeats?.length || months.size > 2 ? "month" : "group";
}
