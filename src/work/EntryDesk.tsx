"use client";

import { type ReactNode, type Ref, useImperativeHandle, useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { formatMoney } from "@/lib/split/money";
import { type Draft, draftAmount, newDraft, saveDraft } from "@/lib/split/draft";
import type { EntryKind, Group } from "@/lib/split/types";
import { patchGroup, removeEntry } from "@/lib/store";
import { useKept } from "@/lib/use-kept";
import { shortDay } from "@/parts/labels";
import { EntryForm } from "./EntryForm";
import { entryDraft } from "./files";
import { done } from "./words";

export type Desk = {
  open: (draft: Draft, saved?: () => void) => void;
  /** Saves without showing the form. */
  save: (draft: Draft) => void;
};
type Open = {
  /** A new one for each time the form is opened. */
  key: number;
  start: Draft;
  /** What it starts with was typed before, and never saved. */
  restored: boolean;
  /** As it is now, once something was typed. */
  typed: Draft | null;
  saved?: () => void;
};

const ADDED: Record<EntryKind, () => string> = { expense: () => t("Expense added"), income: () => t("Income added"), transfer: () => t("Transfer added") };

type Props = {
  group: Group;
  ref: Ref<Desk>;
  /** Only there while the form is closed. */
  children: ReactNode;
};

/** Everything around the entry form: what was typed survives a reload, and closing it by mistake can be taken back. */
export function EntryDesk({ group, ref, children }: Props) {
  const [form, setForm] = useState<Open | null>(null);
  const open = (start: Draft, saved?: () => void, restored = false) => setForm((before) => ({ key: (before?.key ?? 0) + 1, start, restored, typed: restored ? start : null, saved }));
  const stored = useKept<Draft>(entryDraft(group.id), form?.typed ?? null, (kept) => open(kept, undefined, true));

  const save = (draft: Draft, forAll = false) => {
    let first: string | null = null;
    const what = draft.isNew ? ADDED[draft.kind] : () => t("Changes saved");
    patchGroup(
      group.id,
      (before) => {
        const result = saveDraft(before, draft, { forAll });
        first = result.first;
        return result.group;
      },
      what,
    );
    done(what(), first ? t("The first one will be added on {date}.", { date: shortDay(first) }) : draft.isNew && draft.description.trim() ? `${draft.description.trim()}, ${formatMoney(draftAmount(draft), draft.currency)}` : undefined);
  };
  const close = () => {
    setForm(null);
    void stored.forget();
  };
  useImperativeHandle(ref, () => ({ open: (draft, saved) => open(draft, saved), save: (draft) => save(draft) }));

  if (!form) return children;
  return (
    <EntryForm
      key={form.key}
      group={group}
      start={form.start}
      restored={form.restored}
      onTyped={(typed) => setForm((now) => now && { ...now, typed })}
      onSave={(draft, { forAll, another }) => {
        save(draft, forAll);
        form.saved?.();
        if (another) {
          void stored.forget();
          open(newDraft(group, draft.kind, { payerId: draft.payerId, currency: draft.currency, rate: draft.rate, date: draft.date, equalMembers: draft.equalMembers }));
        } else close();
      }}
      onDelete={() => {
        if (removeEntry(group.id, form.start.id)) done(t("Deleted “{name}”", { name: form.start.description }));
        close();
      }}
      onClose={(typed) => {
        close();
        if (typed) toast(t("The entry was not saved."), { id: "done", duration: 12_000, action: { label: t("Go on writing"), onClick: () => open(typed, form.saved, true) } });
      }}
    />
  );
}
