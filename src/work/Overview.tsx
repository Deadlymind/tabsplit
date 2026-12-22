"use client";

import { FolderOpen } from "lucide-react";
import { type CSSProperties, useMemo, useState } from "react";
import { t } from "@/i18n";
import { fileName, save } from "@/kit";
import { computeBalances, totalOutstanding } from "@/lib/split/compute";
import { formatMoney } from "@/lib/split/money";
import { groupName, unreadableCount } from "@/lib/split/presentation";
import { serializeUnreadable } from "@/lib/split/share";
import { computeStats } from "@/lib/split/stats";
import type { Group } from "@/lib/split/types";
import { discardUnreadable, useGroups, useStored, useUnreadable } from "@/lib/store";
import { Dialog } from "@/parts/Dialog";
import { Go } from "@/parts/Go";
import { listOf } from "@/parts/labels";
import { MOST_AROUND, seats } from "@/table/seats";
import { useLocale } from "@/use-locale";
import { NotStored } from "./NotStored";

/** One group as its table from above. */
function GroupTable({ group }: { group: Group }) {
  const lang = useLocale();
  const spent = useMemo(() => computeStats(group).total, [group]);
  const open = useMemo(() => totalOutstanding(computeBalances(group)), [group]);
  const money = (amount: number) => formatMoney(amount, group.currency);
  const around = group.members.slice(0, MOST_AROUND);
  const angles = seats(around.length);
  return (
    <li>
      <Go to={{ g: group.id }} className="group-table">
        <span className={`cloth cloth-${group.color} group-cloth`} aria-hidden="true">
          {around.map((member, i) => (
            <span key={member.id} className="lit group-plate" translate="no" style={{ "--angle": `${angles[i]}deg` } as CSSProperties}>
              {[...member.name.trim()][0]?.toLocaleUpperCase(lang)}
            </span>
          ))}
          <span className="lit group-sign">{group.emoji}</span>
        </span>
        <span className="group-words">
          <b className="display" data-user-content="">
            {groupName(group)}
          </b>
          <span data-user-content="">{listOf(group.members.map((member) => member.name), lang)}</span>
          <span translate="no">{t("{amount} spent", { amount: money(spent) })}</span>
          <strong translate="no">{open ? t("{amount} to settle", { amount: money(open) }) : t("settled up")}</strong>
        </span>
      </Go>
    </li>
  );
}

/** Shown while the browser holds a group that this version cannot read: the data is kept, and can be taken out. */
function UnreadableNotice() {
  useLocale();
  const kept = useUnreadable();
  const [asking, setAsking] = useState(false);
  if (!kept.length) return null;
  const download = () => save(new Blob([serializeUnreadable(kept)], { type: "application/json" }), fileName("tabsplit-unreadable-groups", "json"));
  return (
    <div className="notice" role="status">
      <p>
        <b translate="no">{unreadableCount(kept.length)}</b>
      </p>
      <p>The data is still kept in this browser and nothing was deleted. Download it to keep a copy.</p>
      <div className="notice-do">
        <button type="button" className="btn btn-small" onClick={download}>
          Download the data
        </button>
        <button type="button" className="text-button" onClick={() => setAsking(true)}>
          Discard it
        </button>
      </div>
      {asking && (
        <Dialog
          title={t("Discard this data?")}
          onClose={() => setAsking(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-main"
                onClick={() => {
                  discardUnreadable();
                  setAsking(false);
                }}
              >
                Discard it
              </button>
              <button type="button" className="btn" onClick={() => setAsking(false)}>
                Keep it
              </button>
            </>
          }
        >
          <p>Remove this kept data from this device? This cannot be undone.</p>
        </Dialog>
      )}
    </div>
  );
}

export function Overview({ onOpenFile }: { onOpenFile: () => void }) {
  useLocale();
  const groups = useGroups();
  const stored = useStored();
  return (
    <div className="wrap overview">
      <div className="overview-head">
        <h1>My groups</h1>
        <div className="overview-do">
          <Go to={{ new: "1" }} className="btn btn-main btn-big">
            Start a group
          </Go>
          <button type="button" className="btn" onClick={onOpenFile}>
            <FolderOpen size={19} strokeWidth={2.2} aria-hidden="true" />
            <span>Open a file</span>
          </button>
        </div>
      </div>
      <NotStored />
      <UnreadableNotice />
      <ul className="group-tables">
        {groups.map((group) => (
          <GroupTable key={group.id} group={group} />
        ))}
      </ul>
      <p className="overview-foot">
        {stored && <span>Saved in this browser only. A backup file or a share link brings a group to another device.</span>}{" "}
        <Go to={{ sample: "1" }}>Explore the sample group</Go>
      </p>
    </div>
  );
}
