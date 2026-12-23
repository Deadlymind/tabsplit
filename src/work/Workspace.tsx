"use client";

import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { plural, t } from "@/i18n";
import { toast, useIntake } from "@/kit";
import { unreadableCount } from "@/lib/split/presentation";
import { SAMPLE_GROUP_ID } from "@/lib/split/sample";
import { decodeShare, ImportError, shareFromHash } from "@/lib/split/share";
import type { Group } from "@/lib/split/types";
import { addGroup, catchUp, groupInClassic, onChangedTwice, onLoadProblem, onSaveFailed, undo, useGroup, useGroups, useStored, useUnreadable } from "@/lib/store";
import { dropHash, goTo, holdHash, useHash, useQuery } from "@/lib/use-url";
import { Go } from "@/parts/Go";
import { listOf } from "@/parts/labels";
import { useLocale } from "@/use-locale";
import { type Incoming, OPENS, readFile } from "./files";
import { GroupView } from "./GroupView";
import { ImportGroup } from "./ImportGroup";
import { Keys } from "./Keys";
import { NewGroup } from "./NewGroup";
import { Overview } from "./Overview";
import { tabOf } from "./Tabs";
import { done } from "./words";
import "./work.css";

const ImportList = lazy(() => import("./ImportList"));

/** A group that came in the address, or the reason why it cannot be read. */
type Shared = { group: Group } | { problem: string } | null;

function readShare(hash: string): Shared {
  const packed = shareFromHash(hash);
  if (!packed) return null;
  try {
    return { group: decodeShare(packed) };
  } catch (error) {
    return { problem: error instanceof ImportError ? error.message : "This share link is incomplete or damaged. Ask for it again, or for the group as a file." };
  }
}

/** Entries of repeating expenses come due while nobody looks. This adds them, and says so. */
function addWhatIsDue() {
  const found = catchUp();
  const count = found.reduce((sum, { added }) => sum + added.length, 0);
  if (!count) return;
  const names = [...new Set(found.flatMap(({ added }) => added.map((entry) => entry.description)))];
  toast(plural(count, "{count} repeating entry was due and is on the table now.", "{count} repeating entries were due and are on the table now."), { id: "due", description: listOf(names.slice(0, 5)), duration: 10_000 });
}

/** Everything under /app/: which group, which part of it, and whatever comes in from outside. */
export function Workspace() {
  useLocale();
  const query = useQuery();
  const hash = useHash();
  const shared = useMemo(() => readShare(hash), [hash]);
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const groups = useGroups();
  const unreadable = useUnreadable();

  const empty = groups.length === 0 && unreadable.length === 0;
  const wantsSample = query.get("sample") !== null;
  const wantsNew = query.get("new") !== null;
  const asked = wantsSample ? SAMPLE_GROUP_ID : query.get("g");
  const found = useGroup(asked);
  const sample = useGroup(SAMPLE_GROUP_ID);
  // A group that was here a moment ago is deleted, or its creation was taken back. The list comes in its place.
  const [seen, setSeen] = useState<string | null>(null);
  if (found && found.id !== seen) setSeen(found.id);
  const gone = asked !== null && !found && asked === seen;
  // On the first visit the sample lies on the table, and nothing is stored until something in it changes. Then it gets
  // its own address, and stays where it is instead of making way for the list of groups.
  const plain = asked === null && !wantsNew;
  const [laid, setLaid] = useState(false);
  if (plain ? empty && !laid : laid) setLaid(!laid);
  const changed = plain && laid && groups.some((one) => one.id === SAMPLE_GROUP_ID);
  const group = found ?? (changed || (empty && (plain || gone)) ? sample : undefined);
  const tab = tabOf(query.get("tab"));
  const missing = asked !== null && !wantsNew && !group && !gone;
  const overThere = missing ? groupInClassic(asked) : undefined;
  const stored = useStored();

  const intake = useIntake({
    accept: OPENS,
    dropText: t("Drop a group or a list of expenses"),
    onFiles: ([file]) => {
      void readFile(file).then((read) => {
        if (read) setIncoming(read);
      });
    },
  });

  useEffect(() => {
    onSaveFailed((message) =>
      requestAnimationFrame(() => {
        // The warning is on the page by now. Where it is out of sight, a message says the same.
        const warning = document.querySelector(".not-stored")?.getBoundingClientRect();
        const inSight = warning && warning.bottom > 100 && warning.top < innerHeight - 40 && !document.querySelector("dialog[open]");
        if (!inSight) toast.error(t(message), { id: "storage", duration: 20_000 });
      }),
    );
    onLoadProblem((count) => toast.error(unreadableCount(count), { id: "unreadable", description: t("The data is still kept in this browser and nothing was deleted. Download it to keep a copy.") }));
    onChangedTwice(({ names, back }) =>
      toast(t("Changed in both designs: {names}", { names: listOf([...names.slice(0, 5), ...(names.length > 5 ? ["…"] : [])]) }), {
        id: "twice",
        duration: 30_000,
        description: back ? t("The later change counts. Undo brings back what was here before.") : t("The later change counts."),
        action: back ? { label: t("Undo"), onClick: () => void undo() } : undefined,
      }),
    );
  }, []);
  useEffect(() => {
    if (stored) toast.dismiss("storage");
  }, [stored]);
  useEffect(() => {
    addWhatIsDue();
    const look = () => {
      if (document.visibilityState === "visible") addWhatIsDue();
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  useEffect(() => {
    if (shared) holdHash();
  }, [shared]);
  useEffect(() => {
    if (wantsSample) goTo({ g: SAMPLE_GROUP_ID }, { replace: true });
    else if (gone) goTo({}, { replace: true });
    else if (changed) goTo({ g: SAMPLE_GROUP_ID, tab: tab === "activity" ? "" : tab }, { replace: true });
  }, [wantsSample, gone, changed, tab]);

  const show = (groupId: string) => {
    setIncoming(null);
    dropHash();
    goTo({ g: groupId });
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  return (
    <>
      {intake.field}
      {wantsNew ? (
        <NewGroup />
      ) : group ? (
        <GroupView key={group.id} group={group} tab={tab} others={!empty} onlySample={groups.every((one) => one.id === SAMPLE_GROUP_ID)} onOpenFile={intake.pick} />
      ) : overThere ? (
        <div className="wrap missing-group">
          <h1>This group is only in the classic design</h1>
          <p>You may have deleted it here. You can add it again as it is over there.</p>
          <div>
            <button type="button" className="btn btn-main" onClick={() => done(t("{name} added", { name: addGroup(overThere).name }))}>
              Add it again
            </button>
            <Go to={{}} className="btn">
              All groups
            </Go>
          </div>
        </div>
      ) : missing ? (
        <div className="wrap missing-group">
          <h1>This group is not on this device</h1>
          <p>Groups are only stored in the browser they were made in. Ask for a share link or a backup file, and open it here.</p>
          <div>
            <Go to={{}} className="btn btn-main">
              All groups
            </Go>
            <button type="button" className="btn" onClick={intake.pick}>
              Open a file
            </button>
          </div>
        </div>
      ) : (
        <Overview onOpenFile={intake.pick} />
      )}
      {!group && <Keys onOpenFile={intake.pick} />}
      {shared && <ImportGroup key={hash} incoming={shared} fromLink onClose={dropHash} onDone={show} />}
      {incoming && "group" in incoming && <ImportGroup incoming={incoming} onClose={() => setIncoming(null)} onDone={show} />}
      {incoming && "list" in incoming && (
        <Suspense>
          <ImportList {...incoming} into={group?.id ?? null} onClose={() => setIncoming(null)} onDone={show} />
        </Suspense>
      )}
    </>
  );
}
