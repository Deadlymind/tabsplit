"use client";

import { FolderOpen, Trash2, X } from "lucide-react";
import { type FormEvent, useId, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { removeKey, toast } from "@/kit";
import { today } from "@/lib/split/ids";
import { formatMoney } from "@/lib/split/money";
import { entryCount, groupName } from "@/lib/split/presentation";
import { nextDay } from "@/lib/split/repeat";
import { mentions } from "@/lib/split/stats";
import type { Group, Member } from "@/lib/split/types";
import { memberInUse } from "@/lib/split/stats";
import { addMember, groupInClassic, removeGroup, removeMember, removeRepeat, renameMember, updateGroup } from "@/lib/store";
import { goTo } from "@/lib/use-url";
import { EntrySign, shortDay } from "@/parts/labels";
import { useLocale } from "@/use-locale";
import { draftsOf } from "./files";
import { Look, type LookOf } from "./Look";
import { EVERY_LABEL } from "./Understood";
import { done } from "./words";

const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
const already = (name: string) => toast.error(t("There is already a {name} in this group.", { name }), { id: "name" });

/** A name that can be written over. It is only taken once the field is left. */
function Person({ group, member, place }: { group: Group; member: Member; place: number }) {
  useLocale();
  const [typed, setTyped] = useState<string | null>(null);
  const used = memberInUse(group, member.id);
  const entries = useMemo(() => group.entries.filter((entry) => mentions(entry, member.id)).length, [group.entries, member.id]);
  const commit = () => {
    const name = typed?.trim();
    setTyped(null);
    if (!name || name === member.name) return;
    if (group.members.some((other) => other.id !== member.id && same(other.name, name))) return already(name);
    renameMember(group.id, member.id, name);
    done(t("Renamed to {name}", { name }));
  };
  return (
    <li>
      <input
        className="control"
        value={typed ?? member.name}
        maxLength={60}
        autoComplete="off"
        spellCheck={false}
        aria-label={t("Name of person {number}", { number: place })}
        onChange={(event) => setTyped(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setTyped(null);
        }}
      />
      {used ? (
        <span className="muted" translate="no">
          {entries ? t("In {entries}", { entries: entryCount(entries) }) : t("In a repeating entry")}
        </span>
      ) : (
        <button
          type="button"
          className="icon-button"
          aria-label={t("Remove {name}", { name: member.name })}
          title={t("Remove {name}", { name: member.name })}
          onClick={() => {
            if (group.members.length < 2) return toast(t("The last person has to stay."), { id: "name" });
            if (removeMember(group.id, member.id)) done(t("{name} removed", { name: member.name }));
          }}
        >
          <X size={19} strokeWidth={2.4} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

function People({ group }: { group: Group }) {
  useLocale();
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const add = (event: FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (!next) return field.current?.focus();
    if (group.members.some((member) => same(member.name, next))) return already(next);
    addMember(group.id, next);
    setName("");
    done(t("{name} added", { name: next }));
  };
  return (
    <section>
      <h2>People</h2>
      <ul className="people">
        {group.members.map((member, i) => (
          <Person key={member.id} group={group} member={member} place={i + 1} />
        ))}
      </ul>
      <form className="people-add" onSubmit={add}>
        <input ref={field} className="control" value={name} maxLength={60} autoComplete="off" spellCheck={false} placeholder={t("Another name")} aria-label={t("Name of the person to add")} onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="btn">
          Add
        </button>
      </form>
      <p className="hint">Names only. Someone can be removed while no entry mentions them.</p>
    </section>
  );
}

function Repeats({ group }: { group: Group }) {
  const lang = useLocale();
  const day = today();
  if (!group.repeats?.length) return null;
  return (
    <section>
      <h2>Repeating entries</h2>
      <ul className="rules">
        {group.repeats.map((rule) => {
          const next = nextDay(rule, day);
          return (
            <li key={rule.id}>
              <EntrySign entry={rule.entry} />
              <span className="entry-what">
                <b data-user-content="">{rule.entry.description}</b>
                <span>{t(EVERY_LABEL[rule.every])}</span>
                <span translate="no">{next ? t("Next on {date}", { date: shortDay(next, lang) }) : t("Has ended")}</span>
              </span>
              <b className="sum">{formatMoney(rule.entry.amount, rule.entry.currency)}</b>
              <button
                type="button"
                className="btn btn-small"
                onClick={() => {
                  const what = t("{name} no longer repeats", { name: rule.entry.description });
                  removeRepeat(group.id, rule.id, () => what);
                  done(what);
                }}
              >
                Stop repeating
              </button>
            </li>
          );
        })}
      </ul>
      <p className="hint">Entries that are already on the table stay. To change one that repeats, open its latest entry.</p>
    </section>
  );
}

export function GroupTab({ group, onOpenFile }: { group: Group; onOpenFile: () => void }) {
  useLocale();
  const id = useId();
  const shown: LookOf = { name: groupName(group), emoji: group.emoji, color: group.color, currency: group.currency };
  const [name, setName] = useState<string | null>(null);
  const change = ({ name: typed, ...patch }: Partial<LookOf>) => {
    // An empty name is only a moment while somebody writes: it is never stored.
    if (typed !== undefined) {
      setName(typed.trim() ? null : typed);
      if (typed.trim()) updateGroup(group.id, { name: typed });
    }
    if (Object.keys(patch).length) updateGroup(group.id, patch);
  };
  const remove = () => {
    const title = groupName(group);
    removeGroup(group.id);
    void Promise.allSettled(draftsOf(group.id).map((name) => removeKey(name)));
    goTo({});
    window.scrollTo({ top: 0, behavior: "instant" });
    done(t("Deleted “{name}”", { name: title }));
  };
  return (
    <div className="group-tab">
      <section aria-labelledby={`${id}-look`}>
        <h2 id={`${id}-look`}>The table</h2>
        <Look value={{ ...shown, name: name ?? shown.name }} locked={group.entries.length > 0 || Boolean(group.repeats?.length)} onChange={change} />
      </section>
      <People group={group} />
      <Repeats group={group} />
      <section>
        <h2>Files</h2>
        <p>Bring in a list of expenses from another app or a spreadsheet, or the copy of this group that somebody sent you.</p>
        <button type="button" className="btn" onClick={onOpenFile}>
          <FolderOpen size={19} strokeWidth={2.2} aria-hidden="true" />
          <span>Open a file</span>
        </button>
      </section>
      <section>
        <h2>Clear the table</h2>
        <p>
          {group.id || groupInClassic(group.id)
            ? "The group goes from this design and stays in the classic one. Copies that others have stay with them."
            : "The group goes from this browser. Copies that others have stay with them."}
        </p>
        <button type="button" className="btn btn-danger" onClick={remove}>
          <Trash2 size={19} strokeWidth={2.2} aria-hidden="true" />
          <span>Delete the group</span>
        </button>
      </section>
    </div>
  );
}
