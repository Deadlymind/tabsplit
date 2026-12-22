"use client";

import { ArrowLeftRight, ChevronDown, HandCoins } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { validateEntry } from "@/lib/split/compute";
import { type Draft, draftFromQuick, entryFromDraft } from "@/lib/split/draft";
import { today } from "@/lib/split/ids";
import { readQuick } from "@/lib/split/quick-entry";
import { quickWords } from "@/lib/split/quick-words";
import type { EntryKind, Group } from "@/lib/split/types";
import { addMember } from "@/lib/store";
import { useKept } from "@/lib/use-kept";
import { Menu, MenuItem } from "@/parts/Menu";
import { useLocale } from "@/use-locale";
import { lineDraft } from "./files";
import { Understood } from "./Understood";

type Props = {
  group: Group;
  /** Saves what was understood. */
  onAdd: (draft: Draft) => void;
  /** Opens the form with it, and says when it was saved there. */
  onDetails: (draft: Draft, saved: () => void) => void;
  onNew: (kind: EntryKind) => void;
};

/** One line for a new entry. What was understood stands below it before anything is saved. */
export function QuickLine({ group, onAdd, onDetails, onNew }: Props) {
  const lang = useLocale();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [line, setLine] = useState("");
  const written = line.trim() !== "";
  useKept(lineDraft(group.id), written ? line : null, setLine);
  const quick = readQuick(line, group, { today: today(), lang });
  const draft = draftFromQuick(quick, group);
  const [first, second] = group.members;
  const example = quickWords(lang)
    .example.replace("Ana", first?.name ?? "Ana")
    .replace("Tom", second?.name ?? "Tom");

  const clear = () => setLine("");
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!written) return onNew("expense");
    const [issue] = validateEntry(entryFromDraft(draft, group), group);
    if (issue || quick.strangers.length) {
      toast(quick.strangers.length ? t("Who is meant? Nobody here has that name.") : t(issue.message), { id: "quick" });
      // A missing sum or a stranger is put right in the line, everything else in the form.
      if (quick.amount !== null && !quick.strangers.length) onDetails(draft, clear);
      else field.current?.focus();
      return;
    }
    onAdd(draft);
    clear();
    field.current?.focus();
  };

  return (
    <form className="slip quick-slip" onSubmit={add}>
      <label htmlFor={id}>What did you share?</label>
      <div className="quick-row">
        <input ref={field} id={id} className="pad-line" value={line} maxLength={200} autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="done" placeholder={example} onChange={(event) => setLine(event.target.value)} />
        <div className="quick-buttons">
          <button type="submit" className="btn btn-main btn-big">
            Add expense
          </button>
          <Menu label={t("Add something else")} className="icon-button quick-more" button={<ChevronDown size={22} strokeWidth={2.4} aria-hidden="true" />}>
            <MenuItem icon={ArrowLeftRight} onSelect={() => onNew("transfer")}>
              Record a transfer
            </MenuItem>
            <MenuItem icon={HandCoins} onSelect={() => onNew("income")}>
              Add income or a refund
            </MenuItem>
          </Menu>
        </div>
      </div>
      {written && (
        <div className="quick-read" aria-live="polite">
          <Understood quick={quick} draft={draft} group={group} />
          <div className="quick-do">
            <button type="button" className="text-button" onClick={() => onDetails(draft, clear)}>
              Change the details
            </button>
            {quick.strangers.map((name) => (
              <button key={name} type="button" className="text-button" onClick={() => addMember(group.id, name)}>
                {t("Add {name} to the group", { name })}
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
