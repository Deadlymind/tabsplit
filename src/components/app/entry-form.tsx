"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { sampleField } from "@/lib/split/presentation";

import { useId, useMemo, useState } from "react";
import { AlertCircle, ArrowDown, Check, Minus, Plus, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CATEGORIES } from "@/lib/split/categories";
import { PERCENT_TOTAL, computeEntry, fixRemainder, itemSubtotals, validateEntry, type Issue } from "@/lib/split/compute";
import { newId } from "@/lib/split/ids";
import { CURRENCIES, convertMinor, currencyDecimals, formatMoney, normalizeNumberInput, seedFromId } from "@/lib/split/money";
import type { EntryKind, Group, SplitType } from "@/lib/split/types";
import { saveEntry } from "@/lib/store";
import { cn } from "@/lib/utils";
import { draftAmount, entryFromDraft, guessCategory, newDraft, type Draft } from "./entry-draft";
import { Avatar, HundredthsInput, Money, MoneyInput, NativeSelect, fieldClass, joinNames } from "./shared";

const KINDS: { id: EntryKind; label: string }[] = [
  { id: "expense", label: "Expense" },
  { id: "income", label: "Income" },
  { id: "transfer", label: "Transfer" },
];

const SPLITS: { id: SplitType; label: string; hint: string }[] = [
  { id: "equal", label: "Equally", hint: "The same for everyone ticked." },
  { id: "exact", label: "Amounts", hint: "Type what each person owes." },
  { id: "percent", label: "Percent", hint: "Percentages that add up to 100." },
  { id: "shares", label: "Shares", hint: "Weights: 2 shares pay twice as much as 1." },
  { id: "itemized", label: "Items", hint: "Assign receipt lines; tax and tip follow each person's subtotal." },
];

function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap rounded-xl bg-muted p-1", className)}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "min-h-10 min-w-0 flex-1 basis-16 rounded-lg px-1 py-1 text-sm font-medium whitespace-normal [overflow-wrap:anywhere] text-muted-foreground outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
            value === o.id && "bg-background text-foreground shadow-sm",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** "€3.34 left to assign" with the one-tap fix next to it. */
function Remainder({ text, over, fixLabel, onFix }: { text: string; over: boolean; fixLabel: string | null; onFix: () => void }) {
  return (
    <div
      translate="no"
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm",
        over ? "border-neg/40 bg-neg-soft text-neg" : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
      )}
    >
      <span className="flex items-center gap-1.5 font-medium">
        <AlertCircle className="size-4 shrink-0" /> {text}
      </span>
      {fixLabel && (
        <Button type="button" size="lg" variant="outline" onClick={onFix} className="min-h-10 h-auto max-w-full bg-background whitespace-normal text-foreground">
          <Wand2 /> {fixLabel}
        </Button>
      )}
    </div>
  );
}

function Balanced({ text }: { text: string }) {
  return (
    <p translate="no" role="status" className="flex items-center gap-1.5 px-1 text-sm text-pos">
      <Check className="size-4" /> {text}
    </p>
  );
}

export function EntryDialog({
  group,
  initial,
  onClose,
  onDelete,
  onAnother,
}: {
  group: Group;
  /** The draft to edit; null keeps the dialog closed. */
  initial: Draft | null;
  onClose: () => void;
  onDelete?: (entryId: string) => void;
  /** "Save and add another": the parent swaps in a fresh draft, which remounts the form. */
  onAnother: (draft: Draft) => void;
}) {
  return (
    <Dialog open={initial !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton
        className="flex max-h-dvh flex-col gap-0 overflow-hidden p-0 max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none sm:max-h-[min(92dvh,880px)] sm:max-w-xl"
      >
        {initial && <EntryForm key={initial.id} group={group} initial={initial} onClose={onClose} onDelete={onDelete} onAnother={onAnother} />}
      </DialogContent>
    </Dialog>
  );
}

function EntryForm({
  group,
  initial,
  onClose,
  onDelete,
  onAnother,
}: {
  group: Group;
  initial: Draft;
  onClose: () => void;
  onDelete?: (entryId: string) => void;
  onAnother: (draft: Draft) => void;
}) {
  const lang = useLocale();
  const [d, setD] = useState<Draft>(initial);
  const [attempted, setAttempted] = useState(false);
  const formId = useId();
  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));

  const ids = useMemo(() => group.members.map((m) => m.id), [group.members]);
  const nameOf = (id: string) => group.members.find((m) => m.id === id)?.name ?? t("Someone");
  const decimals = currencyDecimals(d.currency);
  const groupDecimals = currencyDecimals(group.currency);
  const foreign = d.currency !== group.currency;
  const amount = draftAmount(d);
  const seed = seedFromId(d.id);

  const entry = useMemo(() => entryFromDraft(d, group), [d, group]);
  const issues = useMemo(() => validateEntry(entry, group), [entry, group]);
  const result = useMemo(() => computeEntry(entry, group), [entry, group]);
  const issue = (code: Issue["code"]) => issues.find((i) => i.code === code);
  const money = (v: number) => formatMoney(v, d.currency);

  const isTransfer = d.kind === "transfer";
  const isIncome = d.kind === "income";

  function submit(another: boolean) {
    if (issues.length > 0) {
      setAttempted(true);
      toast.error(issues[0].message);
      return;
    }
    saveEntry(group.id, d.description.trim() ? entry : { ...entry, description: t(entry.description) });
    toast.success(d.isNew ? `${isTransfer ? "Transfer" : isIncome ? "Income" : "Expense"} added` : "Changes saved");
    if (another) onAnother(newDraft(group, d.kind, { payerId: d.payerId, currency: d.currency, rate: d.rate, date: d.date, equalMembers: d.equalMembers }));
    else onClose();
  }

  /* ---------- paid by ---------- */
  const paidTotal = ids.reduce((a, id) => a + (d.payerAmounts[id] ?? 0), 0);
  const paidDiff = amount - paidTotal;
  const paidFix = d.payerMode === "multi" && amount > 0 ? fixRemainder(d.payerAmounts, ids, amount, seed) : null;

  /* ---------- split ---------- */
  const exactTotal = ids.reduce((a, id) => a + (d.exact[id] ?? 0), 0);
  const exactDiff = amount - exactTotal;
  const exactFix = amount > 0 ? fixRemainder(d.exact, ids, amount, seed) : null;
  const percentTotal = ids.reduce((a, id) => a + (d.percents[id] ?? 0), 0);
  const percentDiff = PERCENT_TOTAL - percentTotal;
  const percentFix = fixRemainder(d.percents, ids, PERCENT_TOTAL, seed);
  const subtotals = d.splitType === "itemized" ? itemSubtotals(d.items, ids, seed) : {};

  const fixLabel = (fix: ReturnType<typeof fixRemainder>, left: string): string | null => {
    if (!fix) return null;
    if (fix.how === "scale") return t("Scale down to fit");
    if (fix.how === "spread") return t("Spread {amount} across everyone", { amount: left });
    const names = fix.targets.map(nameOf);
    return names.length <= 3 ? t("Give {amount} to {names}", { amount: left, names: joinNames(names) }) : t("Split {amount} between the other {count}", { amount: left, count: names.length.toLocaleString(lang) });
  };
  const pct = (v: number) => (v / 10000).toLocaleString(lang, { style: "percent", maximumFractionDigits: 2 });

  const title = d.isNew ? (isTransfer ? "Record a transfer" : isIncome ? "Add income or a refund" : "Add an expense") : "Edit entry";
  const converted = foreign ? convertMinor(amount, Number(d.rate.replace(",", ".")), decimals, groupDecimals) : amount;

  return (
    <form
      id={formId}
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <div className="border-b px-4 pt-4 pb-3 sm:px-5">
        <DialogTitle className="pr-8 font-heading text-lg font-bold">{title}</DialogTitle>
        <DialogDescription className="sr-only">Describe what was paid, who paid and who it was for.</DialogDescription>
        <Segmented options={KINDS} value={d.kind} onChange={(kind) => set({ kind })} label="Type of entry" className="mt-3" />
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4 sm:px-5">
        {/* What and how much */}
        <div className="space-y-3">
          <div>
            <label htmlFor={`${formId}-desc`} className="sr-only">
              Description
            </label>
            <input
              id={`${formId}-desc`}
              className={fieldClass}
              placeholder={isTransfer ? "Note, e.g. Bank transfer" : isIncome ? "What came in? e.g. Deposit returned" : "What was it? e.g. Dinner"}
              value={sampleField(group.id, d.id, "description", d.description)}
              maxLength={200}
              autoFocus={d.isNew}
              autoComplete="off"
              enterKeyHint="next"
              onChange={(e) => {
                const description = e.target.value;
                set(d.categoryChosen ? { description } : { description, category: guessCategory(description) });
              }}
            />
          </div>
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <label htmlFor={`${formId}-amount`} className="sr-only">
                Amount
              </label>
              {d.splitType === "itemized" && !isTransfer ? (
                <div
                  id={`${formId}-amount`}
                  className="num flex h-14 items-center justify-end rounded-lg border border-dashed border-input px-3 text-2xl font-medium"
                  aria-label={t("Total from receipt lines: {amount}", { amount: money(amount) })}
                >
                  {money(amount)}
                </div>
              ) : (
                <MoneyInput
                  id={`${formId}-amount`}
                  value={d.amount}
                  decimals={decimals}
                  onValueChange={(v) => set({ amount: v })}
                  className="h-14 text-2xl font-medium"
                  aria-invalid={attempted && !!issue("amount")}
                  aria-label="Amount"
                />
              )}
            </div>
            <div className="w-24 shrink-0">
              <label htmlFor={`${formId}-cur`} className="sr-only">
                Currency
              </label>
              <NativeSelect id={`${formId}-cur`} className="h-14" value={d.currency}
                onChange={(e) => {
                  // Amounts are held in the smallest unit of the currency. Keep the figure that was typed: 1500 in
                  // dollars is 150000 cents, and left alone it became 150,000 yen.
                  const currency = e.target.value;
                  const shift = currencyDecimals(currency) - decimals;
                  const conv = (v: number) => (shift >= 0 ? v * 10 ** shift : Math.round(v / 10 ** -shift));
                  const each = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, conv(v)]));
                  set({
                    currency,
                    amount: conv(d.amount),
                    tax: conv(d.tax),
                    tip: conv(d.tip),
                    payerAmounts: each(d.payerAmounts),
                    exact: each(d.exact),
                    items: d.items.map((i) => ({ ...i, amount: conv(i.amount) })),
                  });
                }}
              >
                {!CURRENCIES.some((c) => c.code === d.currency) && <option value={d.currency}>{d.currency}</option>}
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
          {d.splitType === "itemized" && !isTransfer && <p className="px-1 text-xs text-muted-foreground">The total is the sum of the receipt lines, tax and tip below.</p>}
          {foreign && (
            <div className="rounded-lg border bg-muted/40 p-3">
              <label htmlFor={`${formId}-rate`} className="text-sm font-medium">
                Exchange rate
              </label>
              <div dir="ltr" className="mt-1.5 flex items-center gap-2 text-sm">
                <span className="num shrink-0">1 {d.currency} =</span>
                <input
                  id={`${formId}-rate`}
                  className={cn(fieldClass, "num text-right")}
                  inputMode="decimal"
                  placeholder="0.00"
                  value={d.rate}
                  aria-invalid={attempted && !!issue("rate")}
                  onChange={(e) =>
                    set({
                      rate: normalizeNumberInput(e.target.value).replace(/[^\d.,]/g, ""),
                    })
                  }
                />
                <span className="num shrink-0">{group.currency}</span>
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {issue("rate") ? (
                  "Type the rate you were charged. TabSplit does not look rates up."
                ) : (
                  <>
                    {t("Counts as {amount} in the group.", { amount: formatMoney(converted, group.currency) })}
                  </>
                )}
              </p>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor={`${formId}-date`} className="mb-1 block text-xs text-muted-foreground">
                Date
              </label>
              <input id={`${formId}-date`} type="date" className={fieldClass} max="9999-12-31" value={d.date} onChange={(e) => set({ date: e.target.value })} required />
            </div>
            {!isTransfer && (
              <div>
                <label htmlFor={`${formId}-cat`} className="mb-1 block text-xs text-muted-foreground">
                  Category
                </label>
                <NativeSelect id={`${formId}-cat`} value={d.category} onChange={(e) => set({ category: e.target.value, categoryChosen: true })}>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
          </div>
        </div>

        {isTransfer ? (
          <Section title="Who paid whom">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2 max-sm:grid-cols-1 max-sm:items-stretch">
              <div>
                <label htmlFor={`${formId}-from`} className="mb-1 block text-xs text-muted-foreground">
                  From
                </label>
                <NativeSelect id={`${formId}-from`} value={d.payerId} onChange={(e) => set({ payerId: e.target.value })}>
                  {group.members.map((m) => (
                    <option translate="no" key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <ArrowDown className="mx-auto mb-3 size-5 text-muted-foreground sm:-rotate-90 max-sm:mb-0" aria-hidden="true" />
              <div>
                <label htmlFor={`${formId}-to`} className="mb-1 block text-xs text-muted-foreground">
                  To
                </label>
                <NativeSelect id={`${formId}-to`} value={d.toId} onChange={(e) => set({ toId: e.target.value })} aria-invalid={!!issue("transfer-same")}>
                  {group.members.map((m) => (
                    <option translate="no" key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            {issue("transfer-same") && <p className="text-sm text-neg">{issue("transfer-same")!.message}</p>}
            <p className="text-xs text-muted-foreground">This only records that the money changed hands. TabSplit never moves money.</p>
          </Section>
        ) : (
          <>
            <Section
              title={isIncome ? "Received by" : "Paid by"}
              aside={
                <button
                  type="button"
                  className="rounded-md px-2 py-1 text-xs font-medium text-brand-ink underline-offset-2 hover:underline"
                  onClick={() =>
                    set(
                      d.payerMode === "single"
                        ? { payerMode: "multi", payerAmounts: Object.keys(d.payerAmounts).length > 0 ? d.payerAmounts : d.payerId && amount > 0 ? { [d.payerId]: amount } : {} }
                        : { payerMode: "single" },
                    )
                  }
                >
                  {d.payerMode === "single" ? "Several people" : "Just one person"}
                </button>
              }
            >
              {d.payerMode === "single" ? (
                <div role="radiogroup" aria-label={isIncome ? "Received by" : "Paid by"} className="flex flex-wrap gap-2">
                  {group.members.map((m, i) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={d.payerId === m.id}
                      onClick={() => set({ payerId: m.id })}
                      className={cn(
                        "flex h-11 items-center gap-2 rounded-full border py-1 pr-4 pl-1.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                        d.payerId === m.id ? "border-foreground bg-foreground text-background" : "border-input hover:bg-muted",
                      )}
                    >
                      <Avatar name={m.name} index={i} className={cn(d.payerId === m.id && "bg-background!")} />
                      <bdi translate="no">{m.name}</bdi>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {group.members.map((m, i) => (
                    <div key={m.id} className="flex items-center gap-3">
                      <Avatar name={m.name} index={i} />
                      <label translate="no" htmlFor={`${formId}-paid-${m.id}`} className="min-w-0 flex-1 truncate text-sm font-medium">
                        {m.name}
                      </label>
                      <MoneyInput
                        id={`${formId}-paid-${m.id}`}
                        className="w-32"
                        value={d.payerAmounts[m.id] ?? 0}
                        decimals={decimals}
                        onValueChange={(v) => set({ payerAmounts: { ...d.payerAmounts, [m.id]: v } })}
                      />
                    </div>
                  ))}
                  {amount > 0 &&
                    (paidDiff === 0 ? (
                      <Balanced text={t("Adds up to {amount}", { amount: money(amount) })} />
                    ) : (
                      <Remainder
                        over={paidDiff < 0}
                        text={paidDiff > 0 ? t("{amount} still to account for", { amount: money(paidDiff) }) : t("{amount} too much", { amount: money(-paidDiff) })}
                        fixLabel={fixLabel(paidFix, money(paidDiff))}
                        onFix={() => paidFix && set({ payerAmounts: paidFix.values })}
                      />
                    ))}
                </div>
              )}
              {attempted && issue("no-payer") && <p className="text-sm text-neg">{issue("no-payer")!.message}</p>}
            </Section>

            <Section title={isIncome ? "Shared between" : "Split"}>
              <Segmented options={SPLITS} value={d.splitType} onChange={(splitType) => set({ splitType })} label="How to split" />
              <p className="px-1 text-xs text-muted-foreground">{SPLITS.find((s) => s.id === d.splitType)!.hint}</p>

              {d.splitType === "equal" && (
                <div className="space-y-1">
                  <div className="flex justify-end gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => set({ equalMembers: ids })}>
                      Everyone
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => set({ equalMembers: [] })}>
                      Nobody
                    </Button>
                  </div>
                  {group.members.map((m, i) => {
                    const on = d.equalMembers.includes(m.id);
                    return (
                      <label key={m.id} className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted/60", !on && "opacity-60")}>
                        <Checkbox
                          checked={on}
                          onCheckedChange={(v) => set({ equalMembers: v ? [...d.equalMembers, m.id] : d.equalMembers.filter((id) => id !== m.id) })}
                          className="size-5"
                          translate="no"
                          aria-label={m.name}
                        />
                        <Avatar name={m.name} index={i} />
                        <span translate="no" className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</span>
                        <Money value={on ? (result.shares[m.id] ?? 0) : 0} currency={d.currency} className="text-sm text-muted-foreground" />
                      </label>
                    );
                  })}
                </div>
              )}

              {d.splitType === "exact" && (
                <div className="space-y-2">
                  {group.members.map((m, i) => (
                    <div key={m.id} className="flex items-center gap-3">
                      <Avatar name={m.name} index={i} />
                      <label translate="no" htmlFor={`${formId}-exact-${m.id}`} className="min-w-0 flex-1 truncate text-sm font-medium">
                        {m.name}
                      </label>
                      <MoneyInput
                        id={`${formId}-exact-${m.id}`}
                        className="w-32"
                        value={d.exact[m.id] ?? 0}
                        decimals={decimals}
                        onValueChange={(v) => set({ exact: { ...d.exact, [m.id]: v } })}
                      />
                    </div>
                  ))}
                  {amount > 0 &&
                    (exactDiff === 0 ? (
                      <Balanced text={t("Adds up to {amount}", { amount: money(amount) })} />
                    ) : (
                      <Remainder
                        over={exactDiff < 0}
                        text={exactDiff > 0 ? t("{amount} left to assign", { amount: money(exactDiff) }) : t("{amount} over the total", { amount: money(-exactDiff) })}
                        fixLabel={fixLabel(exactFix, money(exactDiff))}
                        onFix={() => exactFix && set({ exact: exactFix.values })}
                      />
                    ))}
                </div>
              )}

              {d.splitType === "percent" && (
                <div className="space-y-2">
                  {group.members.map((m, i) => (
                    <div key={m.id} className="flex items-center gap-3">
                      <Avatar name={m.name} index={i} />
                      <label htmlFor={`${formId}-pct-${m.id}`} className="min-w-0 flex-1 truncate text-sm font-medium">
                        <bdi translate="no">{m.name}</bdi>
                        <Money value={result.shares[m.id] ?? 0} currency={d.currency} className="block text-xs font-normal text-muted-foreground" />
                      </label>
                      <div className="relative w-28">
                        <HundredthsInput
                          id={`${formId}-pct-${m.id}`}
                          className="pr-8"
                          value={d.percents[m.id] ?? 0}
                          onValueChange={(v) => set({ percents: { ...d.percents, [m.id]: v } })}
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground">%</span>
                      </div>
                    </div>
                  ))}
                  {percentDiff === 0 ? (
                    <Balanced text={t("Adds up to {amount}", { amount: pct(PERCENT_TOTAL) })} />
                  ) : (
                    <Remainder
                      over={percentDiff < 0}
                      text={percentDiff > 0 ? t("{amount} left to assign", { amount: pct(percentDiff) }) : t("{amount} over 100%", { amount: pct(-percentDiff) })}
                      fixLabel={fixLabel(percentFix, pct(percentDiff))}
                      onFix={() => percentFix && set({ percents: percentFix.values })}
                    />
                  )}
                </div>
              )}

              {d.splitType === "shares" && (
                <div className="space-y-2">
                  {group.members.map((m, i) => {
                    const v = d.shares[m.id] ?? 0;
                    const step = (delta: number) => set({ shares: { ...d.shares, [m.id]: Math.max(0, v + delta) } });
                    return (
                      <div key={m.id} className={cn("flex items-center gap-3", v === 0 && "opacity-60")}>
                        <Avatar name={m.name} index={i} />
                        <label htmlFor={`${formId}-share-${m.id}`} className="min-w-0 flex-1 truncate text-sm font-medium">
                          <bdi translate="no">{m.name}</bdi>
                          <Money value={result.shares[m.id] ?? 0} currency={d.currency} className="block text-xs font-normal text-muted-foreground" />
                        </label>
                        <div className="flex items-center gap-1">
                          <Button type="button" variant="outline" size="icon-lg" className="size-11" onClick={() => step(v % 100 === 0 ? -100 : -(v % 100))} disabled={v === 0} aria-label={t("One share fewer for {name}", { name: m.name })}>
                            <Minus />
                          </Button>
                          <HundredthsInput
                            id={`${formId}-share-${m.id}`}
                            className="w-16 px-1 text-center"
                            value={v}
                            onValueChange={(next) => set({ shares: { ...d.shares, [m.id]: next } })}
                          />
                          <Button type="button" variant="outline" size="icon-lg" className="size-11" onClick={() => step(100 - (v % 100))} aria-label={t("One share more for {name}", { name: m.name })}>
                            <Plus />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {d.splitType === "itemized" && (
                <div className="space-y-3">
                  <ul className="space-y-3">
                    {d.items.map((item, index) => {
                      const patch = (p: Partial<typeof item>) => set({ items: d.items.map((x) => (x.id === item.id ? { ...x, ...p } : x)) });
                      const unassigned = attempted && item.amount > 0 && item.members.length === 0;
                      return (
                        <li key={item.id} className={cn("space-y-2 rounded-xl border p-3", unassigned && "border-neg/60")}>
                          <div className="flex items-center gap-2">
                            <input
                              className={cn(fieldClass, "flex-1")}
                              placeholder={t("Line {number}, e.g. Pizza", { number: (index + 1).toLocaleString(lang) })}
                              aria-label={t("Name of line {number}", { number: (index + 1).toLocaleString(lang) })}
                              value={sampleField(group.id, d.id, "item", item.name, item.id)}
                              maxLength={120}
                              onChange={(e) => patch({ name: e.target.value })}
                            />
                            <MoneyInput
                              className="w-28"
                              value={item.amount}
                              decimals={decimals}
                              onValueChange={(v) => patch({ amount: v })}
                              aria-label={t("Amount of line {number}", { number: (index + 1).toLocaleString(lang) })}
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-lg"
                              className="size-11 shrink-0 text-muted-foreground"
                              aria-label={t("Remove line {number}", { number: (index + 1).toLocaleString(lang) })}
                              disabled={d.items.length === 1}
                              onClick={() => set({ items: d.items.filter((x) => x.id !== item.id) })}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("Who shares line {number}", { number: (index + 1).toLocaleString(lang) })}>
                            {group.members.map((m) => {
                              const on = item.members.includes(m.id);
                              return (
                                <button translate="no"
                                  key={m.id}
                                  type="button"
                                  aria-pressed={on}
                                  onClick={() => patch({ members: on ? item.members.filter((id) => id !== m.id) : [...item.members, m.id] })}
                                  className={cn(
                                    "h-9 rounded-full border px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                                    on ? "border-foreground bg-foreground text-background" : "border-input text-muted-foreground hover:bg-muted",
                                  )}
                                >
                                  {m.name}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              className="h-9 rounded-full px-2 text-xs font-medium text-brand-ink underline-offset-2 hover:underline"
                              onClick={() => patch({ members: item.members.length === ids.length ? [] : ids })}
                            >
                              {item.members.length === ids.length ? "Clear" : "Everyone"}
                            </button>
                          </div>
                          {unassigned && <p className="text-sm text-neg">Choose who shares this line.</p>}
                        </li>
                      );
                    })}
                  </ul>
                  <Button type="button" variant="outline" className="h-11 w-full" onClick={() => set({ items: [...d.items, { id: newId(), name: "", amount: 0, members: [] }] })}>
                    <Plus /> Add a line
                  </Button>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor={`${formId}-tax`} className="mb-1 block text-xs text-muted-foreground">
                        Tax
                      </label>
                      <MoneyInput id={`${formId}-tax`} value={d.tax} decimals={decimals} onValueChange={(v) => set({ tax: v })} />
                    </div>
                    <div>
                      <label htmlFor={`${formId}-tip`} className="mb-1 block text-xs text-muted-foreground">
                        Tip / service
                      </label>
                      <MoneyInput id={`${formId}-tip`} value={d.tip} decimals={decimals} onValueChange={(v) => set({ tip: v })} />
                    </div>
                  </div>
                  <div className="rounded-xl bg-muted/50 p-3 text-sm">
                    <div className="mb-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Each person pays</div>
                    {group.members
                      .filter((m) => (result.shares[m.id] ?? 0) > 0)
                      .map((m) => (
                        <div key={m.id} className="flex items-baseline gap-2 py-0.5">
                          <span translate="no" className="font-medium">{m.name}</span>
                          <span className="text-xs text-muted-foreground">
                            {t("{subtotal} + {extra} tax and tip", { subtotal: money(subtotals[m.id] ?? 0), extra: money((result.shares[m.id] ?? 0) - (subtotals[m.id] ?? 0)) })}
                          </span>
                          <span className="leader" />
                          <Money value={result.shares[m.id] ?? 0} currency={d.currency} className="font-medium" />
                        </div>
                      ))}
                    {Object.keys(subtotals).length === 0 && <p className="text-muted-foreground">Add lines and tap the people who shared each one.</p>}
                  </div>
                </div>
              )}
              {attempted && issue("no-participants") && <p className="text-sm text-neg">{issue("no-participants")!.message}</p>}
              {attempted && issue("items-empty") && <p className="text-sm text-neg">{issue("items-empty")!.message}</p>}
            </Section>
          </>
        )}

        <div>
          <label htmlFor={`${formId}-note`} className="mb-1 block text-xs text-muted-foreground">
            Note (optional)
          </label>
          <textarea
            id={`${formId}-note`}
            className={cn(fieldClass, "h-auto min-h-11 resize-y py-2.5")}
            rows={1}
            maxLength={500}
            value={sampleField(group.id, d.id, "note", d.note)}
            onChange={(e) => set({ note: e.target.value })}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t bg-muted/40 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
        {!d.isNew && onDelete && (
          <Button type="button" variant="destructive" className="h-11 px-3" onClick={() => onDelete(d.id)}>
            <Trash2 /> <span className="max-sm:sr-only">Delete</span>
          </Button>
        )}
        <div className="flex-1" />
        {d.isNew && (
          <Button type="button" variant="outline" className="h-11 px-3" onClick={() => submit(true)}>
            Save and add another
          </Button>
        )}
        <Button type="submit" className="h-11 bg-brand px-5 text-base font-semibold text-brand-foreground hover:bg-brand/85">
          {d.isNew ? "Save" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
