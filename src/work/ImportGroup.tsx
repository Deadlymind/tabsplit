"use client";

import { useId, useMemo, useState } from "react";
import { locale, t } from "@/i18n";
import { formatMoney } from "@/lib/split/money";
import { displayGroup, entryCount, groupName, peopleCount } from "@/lib/split/presentation";
import { canMerge, previewMerge } from "@/lib/split/share";
import { computeStats } from "@/lib/split/stats";
import type { Group } from "@/lib/split/types";
import { importGroup, type ImportMode, useGroups } from "@/lib/store";
import { Dialog } from "@/parts/Dialog";
import { listOf } from "@/parts/labels";
import { useLocale } from "@/use-locale";
import { done } from "./words";

type Props = {
  incoming: { group: Group } | { problem: string };
  fromLink?: boolean;
  onClose: () => void;
  /** With the group to show. */
  onDone: (id: string) => void;
};

export function ImportGroup(props: Props) {
  useLocale();
  const { incoming, onClose } = props;
  if ("group" in incoming) return <Arrived {...props} group={incoming.group} />;
  return (
    <Dialog
      title={t("This link cannot be read")}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-main" data-autofocus="" onClick={onClose}>
          Close
        </button>
      }
    >
      <p>{t(incoming.problem)}</p>
    </Dialog>
  );
}

/** A group from a link or a file, before anything of it is taken over. */
function Arrived({ group: incoming, fromLink, onClose, onDone }: Props & { group: Group }) {
  const lang = useLocale();
  const id = useId();
  const mine = useGroups().find((group) => group.id === incoming.id);
  const shown = useMemo(() => displayGroup(incoming, lang), [incoming, lang]);
  const spent = useMemo(() => computeStats(incoming).total, [incoming]);
  const mergeable = mine ? canMerge(mine, incoming) : false;
  const preview = useMemo(() => (mine && mergeable ? previewMerge(displayGroup(mine, lang), shown) : null), [mine, mergeable, shown, lang]);
  const [chosen, setChosen] = useState<ImportMode | null>(null);
  const mode: ImportMode = mine ? (chosen ?? (mergeable ? "merge" : "copy")) : "add";

  const count = (n: number) => n.toLocaleString(locale());
  /** What happens to which entries. With their names, because the version of one side goes. */
  const change = (key: "New entries: {count}" | "Updated: {count}" | "Deleted: {count}", names: string[]) => names.length > 0 && `${t(key, { count: count(names.length) })} (${names.slice(0, 4).join(", ")}${names.length > 4 ? ", …" : ""})`;
  const changes = preview
    ? [
        change("New entries: {count}", preview.added),
        change("Updated: {count}", preview.updated),
        change("Deleted: {count}", preview.removed),
        preview.newMembers > 0 && t("New people: {count}", { count: count(preview.newMembers) }),
      ].filter((text) => text !== false)
    : [];
  const ways: { mode: ImportMode; label: string; text: string; off?: boolean }[] = [
    {
      mode: "merge",
      label: t("Merge"),
      off: !mergeable,
      text: !mergeable ? t("Not possible: your copy is in another currency, and nobody knows the rate.") : changes.length ? t("Keep entries from both copies. The latest edit of each wins.") : t("Keep entries from both copies. Your copy already has everything that is in this one."),
    },
    { mode: "replace", label: t("Replace"), text: t("Overwrite your copy with this one. Entries only you have are lost.") },
    { mode: "copy", label: t("Keep both"), text: t("Add this one as a separate group.") },
  ];
  const label = mine ? ways.find((way) => way.mode === mode)?.label : t("Add to my groups");

  const take = () => {
    const to = importGroup(incoming, mode);
    done(mode === "merge" ? t("Groups merged") : mode === "replace" ? t("Group replaced") : t("Group added"));
    onDone(to);
  };

  return (
    <Dialog
      title={fromLink ? t("Someone shared a group with you") : t("A group from a file")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-main" data-autofocus="" onClick={take}>
            {label}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      <div className={`arrived cloth cloth-${shown.color}`}>
        <div className="slip lit">
          <p className="display" data-user-content="">
            {shown.emoji} {shown.name}
          </p>
          <p data-user-content="">{listOf(shown.members.map((member) => member.name), lang)}</p>
          <p className="muted" translate="no">
            <span>{peopleCount(shown.members.length)}</span> <span>{entryCount(shown.entries.length)}</span> <span>{t("{amount} spent", { amount: formatMoney(spent, shown.currency) })}</span>
          </p>
        </div>
      </div>
      {mine ? (
        <fieldset className="ways">
          <legend translate="no">{t("You already have {name} on this device. What should happen?", { name: groupName(mine) })}</legend>
          {ways.map((way) => (
            <label key={way.mode} data-off={way.off || undefined}>
              <input type="radio" name={id} checked={mode === way.mode} disabled={way.off} onChange={() => setChosen(way.mode)} />
              <span>
                <b>{way.label}</b>
                <span>{way.text}</span>
                {way.mode === "merge" && changes.length > 0 && (
                  <span className="changes" translate="no">
                    {changes.map((text) => (
                      <span key={text}>{text}</span>
                    ))}
                  </span>
                )}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        <p className="hint">{fromLink ? t("This link contains a snapshot of a group. Nothing was uploaded: the data is in the link itself.") : t("Saved on this device only, like every group.")}</p>
      )}
    </Dialog>
  );
}
