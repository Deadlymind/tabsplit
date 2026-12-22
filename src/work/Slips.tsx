"use client";

import { Copy, EllipsisVertical, ListFilter, Pencil, Repeat2, Search, Trash2 } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { locale, plural, t } from "@/i18n";
import { CATEGORIES } from "@/lib/split/categories";
import { computeEntry } from "@/lib/split/compute";
import { formatMoney, signedMoney } from "@/lib/split/money";
import { entryCount } from "@/lib/split/presentation";
import { ruleOf } from "@/lib/split/draft";
import { computeStats, type EntryFilter, filterEntries, sortEntries } from "@/lib/split/stats";
import type { Entry, Group } from "@/lib/split/types";
import { dayLabel, EntrySign } from "@/parts/labels";
import { Menu, MenuItem } from "@/parts/Menu";
import { useLocale } from "@/use-locale";
import { entryLine } from "./words";

/** Days on the page at first. The rest of a long list comes when it is asked for. */
const DAYS = 40;

export type EntryActions = { onEdit: (entry: Entry) => void; onCopy: (entry: Entry) => void; onDelete: (entry: Entry) => void };

function Row({ entry, group, onEdit, onCopy, onDelete }: { entry: Entry; group: Group } & EntryActions) {
  const converted = entry.currency === group.currency ? null : computeEntry(entry, group).totalGroup;
  const repeats = ruleOf(group, entry.id) !== undefined;
  return (
    <li className="entry" data-entry={entry.id} data-kind={entry.kind}>
      <button type="button" className="entry-main" onClick={() => onEdit(entry)}>
        <EntrySign entry={entry} />
        <span className="entry-what">
          <b data-user-content="">{entry.description}</b>
          <span translate="no">{entryLine(entry, group)}</span>
        </span>{" "}
        <span className="entry-sum">
          <b className="sum">{entry.kind === "income" ? signedMoney(-entry.amount, entry.currency) : formatMoney(entry.amount, entry.currency)}</b>
          {converted !== null && <span className="sum">{formatMoney(converted, group.currency)}</span>}
        </span>
        {repeats && <Repeat2 className="entry-repeats" size={16} strokeWidth={2.4} aria-label={t("Repeats")} />}
      </button>
      <Menu label={t("Actions for {name}", { name: entry.description })} className="icon-button entry-more" button={<EllipsisVertical size={20} strokeWidth={2.2} aria-hidden="true" />}>
        <MenuItem icon={Pencil} onSelect={() => onEdit(entry)}>
          Edit
        </MenuItem>
        <MenuItem icon={Copy} onSelect={() => onCopy(entry)}>
          Duplicate
        </MenuItem>
        <MenuItem icon={Trash2} danger onSelect={() => onDelete(entry)}>
          Delete
        </MenuItem>
      </Menu>
    </li>
  );
}

/** Entries that are sorted by date, in one packet for each day. */
function daysOf(entries: Entry[]): { day: string; entries: Entry[] }[] {
  const days: { day: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.day === entry.date) last.entries.push(entry);
    else days.push({ day: entry.date, entries: [entry] });
  }
  return days;
}

/** Everything of one day on one slip of paper, with its sum at the end. */
function Day({ day, entries, group, ...actions }: { day: string; entries: Entry[]; group: Group } & EntryActions) {
  const total = computeStats(group, entries).total;
  return (
    <section className="slip day">
      <h3 translate="no">{dayLabel(day)}</h3>
      <ul>
        {entries.map((entry) => (
          <Row key={entry.id} entry={entry} group={group} {...actions} />
        ))}
      </ul>
      {entries.filter((entry) => entry.kind !== "transfer").length > 1 && (
        <p className="day-total">
          <span>Total</span> <span className="sum">{formatMoney(total, group.currency)}</span>
        </p>
      )}
    </section>
  );
}

/** The list of a group, with a search and filters. */
export function Slips({ group, ...actions }: { group: Group } & EntryActions) {
  useLocale();
  const id = useId();
  const [filter, setFilter] = useState<EntryFilter>({});
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(DAYS);
  const active = [filter.memberId, filter.category, filter.kind, filter.from, filter.to].filter(Boolean).length;
  const filtering = active > 0 || Boolean(filter.query?.trim());
  const change = (patch: EntryFilter) => setFilter({ ...filter, ...patch });

  const entries = useMemo(() => sortEntries(filterEntries(group, filter)), [group, filter]);
  const total = useMemo(() => computeStats(group, entries).total, [group, entries]);
  const byDay = useMemo(() => daysOf(entries), [entries]);

  if (!group.entries.length)
    return (
      <div className="empty">
        <h2>Nothing on the table yet</h2>
        <p>Write the first expense in the line above: what it was, how much, and who paid.</p>
      </div>
    );
  return (
    <>
      <div className="finder">
        <div className="finder-line">
          <Search size={19} strokeWidth={2.2} aria-hidden="true" />
          <input type="search" className="control" data-search-field="" placeholder="Search entries" aria-label="Search entries" value={filter.query ?? ""} onChange={(event) => change({ query: event.target.value })} />
        </div>
        <button type="button" className="btn btn-small" aria-expanded={open} aria-controls={`${id}-filters`} data-once="" onClick={() => setOpen(!open)}>
          <ListFilter size={18} strokeWidth={2.2} aria-hidden="true" />
          <span>{active ? t("Filters: {count}", { count: active.toLocaleString(locale()) }) : t("Filters")}</span>
        </button>
        <p className="finder-count" role="status">
          <span translate="no">{filtering ? t("{entries} of {total}", { entries: entryCount(entries.length), total: group.entries.length.toLocaleString(locale()) }) : entryCount(entries.length)}</span>
          <span translate="no">{t("{amount} spent", { amount: formatMoney(total, group.currency) })}</span>
        </p>
        {filtering && (
          <button type="button" className="text-button" onClick={() => setFilter({})}>
            Clear filters
          </button>
        )}
      </div>
      <div id={`${id}-filters`} className="filters" hidden={!open}>
        <div className="field">
          <label htmlFor={`${id}-who`}>Person</label>
          <select id={`${id}-who`} className="control" value={filter.memberId ?? ""} onChange={(event) => change({ memberId: event.target.value || undefined })}>
            <option value="">Anyone</option>
            {group.members.map((member) => (
              <option key={member.id} value={member.id} translate="no">
                {member.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-category`}>Category</label>
          <select id={`${id}-category`} className="control" value={filter.category ?? ""} onChange={(event) => change({ category: event.target.value || undefined })}>
            <option value="">All categories</option>
            {CATEGORIES.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-kind`}>Type</label>
          <select id={`${id}-kind`} className="control" value={filter.kind ?? ""} onChange={(event) => change({ kind: (event.target.value || undefined) as EntryFilter["kind"] })}>
            <option value="">All types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income and refunds</option>
            <option value="transfer">Transfers</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-from`}>From</label>
          <input id={`${id}-from`} type="date" className="control" max={filter.to} value={filter.from ?? ""} onChange={(event) => change({ from: event.target.value || undefined })} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-to`}>To</label>
          <input id={`${id}-to`} type="date" className="control" min={filter.from} value={filter.to ?? ""} onChange={(event) => change({ to: event.target.value || undefined })} />
        </div>
      </div>
      {entries.length === 0 ? (
        <p className="empty">No entries match these filters.</p>
      ) : (
        <div className="days">
          {byDay.slice(0, days).map((one) => (
            <Day key={one.day} {...one} group={group} {...actions} />
          ))}
        </div>
      )}
      {byDay.length > days && (
        <button type="button" className="btn more-days" onClick={() => setDays(days + 3 * DAYS)}>
          {plural(byDay.length - days, "Show {count} older day", "Show {count} older days")}
        </button>
      )}
    </>
  );
}
