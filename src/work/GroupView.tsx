"use client";

import { useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { computeBalances } from "@/lib/split/compute";
import { type Draft, draftFromCopy, draftFromEntry, newDraft } from "@/lib/split/draft";
import { displayGroup } from "@/lib/split/presentation";
import { SAMPLE_GROUP_ID } from "@/lib/split/sample";
import { settle } from "@/lib/split/settle";
import { computeStats } from "@/lib/split/stats";
import type { Entry, Group } from "@/lib/split/types";
import { removeEntry } from "@/lib/store";
import { goTo } from "@/lib/use-url";
import { Go } from "@/parts/Go";
import { useLocale } from "@/use-locale";
import { Band, GroupBar } from "./Band";
import { type Desk, EntryDesk } from "./EntryDesk";
import { GroupTab } from "./GroupTab";
import { Keys } from "./Keys";
import { NotStored } from "./NotStored";
import { Payments } from "./Payments";
import { PrintSheet } from "./PrintSheet";
import { QuickLine } from "./QuickLine";
import { SettleUp } from "./SettleUp";
import { ChatDialog, LinkDialog } from "./ShareDialogs";
import { ShareMenu } from "./ShareMenu";
import { Slips } from "./Slips";
import { Spending } from "./Spending";
import { type Tab, Tabs } from "./Tabs";
import { done, paymentsTitle } from "./words";

type Props = {
  /** As it is stored. */
  group: Group;
  tab: Tab;
  /** Whether other groups are kept in this browser. */
  others: boolean;
  /** Whether the visitor has no group of their own yet. */
  onlySample: boolean;
  onOpenFile: () => void;
};

/** A group is a table: its people around the top, what they shared as slips below. */
export function GroupView({ group: stored, tab, others, onlySample, onOpenFile }: Props) {
  const lang = useLocale();
  const desk = useRef<Desk>(null);
  const [shown, setShown] = useState<"chat" | "link" | null>(null);
  const [person, setPerson] = useState<{ id: string; goThere: boolean } | null>(null);

  // The sample speaks the language of the page. Everything a visitor wrote stays as it is.
  const group = useMemo(() => displayGroup(stored, lang), [stored, lang]);
  const balances = useMemo(() => computeBalances(group), [group]);
  const payments = useMemo(() => settle(balances, group.members.map((member) => member.id)), [balances, group.members]);
  const stats = useMemo(() => computeStats(group), [group]);

  const open = (draft: Draft, saved?: () => void) => desk.current?.open(draft, saved);
  const actions = {
    // The form works on what is stored, so that a translated text of the sample is not saved by accident.
    onEdit: ({ id }: Entry) => {
      const entry = stored.entries.find((one) => one.id === id);
      if (entry) open(draftFromEntry(entry, stored));
    },
    onCopy: (entry: Entry) => open(draftFromCopy(entry, stored)),
    onDelete: ({ id, description }: Entry) => {
      const what = t("Deleted “{name}”", { name: description });
      if (removeEntry(stored.id, id, () => what)) done(what);
    },
  };

  return (
    <div className={`group cloth-colours cloth-${group.color}`}>
      {stored.id === SAMPLE_GROUP_ID && onlySample && (
        <p className="sample-note">
          <span>This is a sample to try things out, so change whatever you like.</span> <Go to={{ new: "1" }}>Start your own group</Go>
        </p>
      )}
      <GroupBar group={group} back={others} share={<ShareMenu group={group} onChat={() => setShown("chat")} onLink={() => setShown("link")} />} />
      <NotStored group={group} />
      <Band
        group={group}
        balances={balances}
        spent={stats.total}
        onPerson={(id) => {
          setPerson({ id, goThere: true });
          goTo({ g: stored.id, tab: "settle" });
        }}
      />
      <Tabs groupId={stored.id} tab={tab} onAdd={() => open(newDraft(stored))} />
      <div className="wrap group-part">
        {tab === "activity" && (
          <>
            <QuickLine group={stored} onAdd={(draft) => desk.current?.save(draft)} onDetails={open} onNew={(kind) => open(newDraft(stored, kind))} />
            <div className="slips" data-alone={!payments.length || undefined}>
              <div className="slips-main">
                <Slips group={group} {...actions} />
              </div>
              {payments.length > 0 && (
                <aside className="slips-aside">
                  <h2>{paymentsTitle(payments.length)}</h2>
                  <Payments group={group} payments={payments} />
                  <Go to={{ g: stored.id, tab: "settle" }} stay>
                    How the balances came about
                  </Go>
                </aside>
              )}
            </div>
          </>
        )}
        {tab === "settle" && <SettleUp group={group} balances={balances} payments={payments} person={person} onPerson={(id) => setPerson(id ? { id, goThere: false } : null)} onEdit={actions.onEdit} onChat={() => setShown("chat")} />}
        {tab === "insights" && <Spending group={stored} stats={stats} />}
        {tab === "group" && <GroupTab group={stored} onOpenFile={onOpenFile} />}
      </div>
      <EntryDesk ref={desk} group={stored}>
        <Keys group={group} onAdd={() => open(newDraft(stored))} onOpenFile={onOpenFile} />
      </EntryDesk>
      {shown === "chat" && <ChatDialog group={group} onClose={() => setShown(null)} />}
      {shown === "link" && <LinkDialog group={stored} onClose={() => setShown(null)} />}
      <PrintSheet group={group} balances={balances} payments={payments} stats={stats} />
    </div>
  );
}
