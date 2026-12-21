"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { unreadableCount } from "@/lib/split/presentation";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SAMPLE_GROUP_ID, sampleGroup } from "@/lib/split/sample";
import { ImportError, decodeShare, shareFromHash } from "@/lib/split/share";
import { importGroup, onLoadProblem, onSaveFailed, useGroups, useHydrated } from "@/lib/store";
import { setQuery, useQuery } from "@/lib/use-url";
import { GroupDialog } from "./group-dialog";
import { GroupList } from "./group-list";
import { GroupView } from "./group-view";
import { ImportDialog, type PendingImport } from "./import-dialog";

type Shared = { pending: PendingImport | null; error: string | null };

function UnreadableMessage({ count }: { count: number }) {
  useLocale();
  return <span translate="no">{unreadableCount(count)} {t("The data is kept: open My groups to download it.")}</span>;
}

/** Reads a shared group from the address bar (`#g=…`). Does not change anything. */
function readShared(): Shared {
  if (typeof window === "undefined") return { pending: null, error: null };
  const payload = shareFromHash(window.location.hash);
  if (!payload) return { pending: null, error: null };
  try {
    return { pending: { group: decodeShare(payload), source: "link" }, error: null };
  } catch (error) {
    return { pending: null, error: error instanceof ImportError ? error.message : "This share link could not be read." };
  }
}

/** Takes the snapshot out of the address bar once it has been read, so a reload does not ask again. */
function clearSharedHash() {
  if (shareFromHash(window.location.hash)) {
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
  }
}

export function AppShell() {
  const hydrated = useHydrated();
  const groups = useGroups();
  const query = useQuery();
  const [initial] = useState(readShared);
  const [pending, setPending] = useState<PendingImport | null>(initial.pending);
  const [creating, setCreating] = useState(false);

  const groupId = query.get("g");
  const tab = query.get("tab") ?? "activity";
  const wantsSample = query.get("sample") !== null;
  const group = groupId ? groups.find((g) => g.id === groupId) : undefined;

  useEffect(() => {
    onSaveFailed((message) => toast.error(message, { duration: 10000 }));
    onLoadProblem((count) =>
      toast.error(
        <UnreadableMessage count={count} />,
        { duration: 15000 },
      ),
    );
    // A share link opened while the app is already on screen.
    clearSharedHash();
    if (initial.error) toast.error(initial.error, { duration: 10000 });
    const onHash = () => {
      const shared = readShared();
      clearSharedHash();
      if (shared.pending) setPending(shared.pending);
      else if (shared.error) toast.error(shared.error, { duration: 10000 });
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [initial]);

  function openSample() {
    if (!groups.some((g) => g.id === SAMPLE_GROUP_ID)) importGroup(sampleGroup(), "add");
    setQuery({ sample: null, g: SAMPLE_GROUP_ID, tab: null });
  }

  // `?sample=1` (used by links on the landing page) opens the sample group.
  useEffect(() => {
    if (!hydrated || !wantsSample) return;
    if (!groups.some((g) => g.id === SAMPLE_GROUP_ID)) importGroup(sampleGroup(), "add");
    setQuery({ sample: null, g: SAMPLE_GROUP_ID, tab: null }, { replace: true });
  }, [hydrated, wantsSample, groups]);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 py-6" aria-busy="true" aria-label="Loading your groups">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-muted" />
        <div className="h-20 animate-pulse rounded-2xl bg-muted" />
        <div className="h-20 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  return (
    <>
      {group ? (
        <GroupView
          key={group.id}
          group={group}
          tab={tab}
          onTab={(next) => setQuery({ tab: next === "activity" ? null : next })}
          onBack={() => setQuery({ g: null, tab: null })}
          onImport={setPending}
        />
      ) : groupId && !wantsSample ? (
        <div className="mx-auto max-w-md py-16 text-center">
          <h1 className="text-2xl font-extrabold tracking-tight">This group is not on this device</h1>
          <p className="mt-2 text-muted-foreground">
            Groups live in the browser they were made in. Ask for a share link or the group file to open it here.
          </p>
          <Button className="mt-6 h-11 px-5" onClick={() => setQuery({ g: null, tab: null })}>
            See my groups
          </Button>
        </div>
      ) : (
        <GroupList groups={groups} onOpen={(id) => setQuery({ g: id, tab: null })} onNew={() => setCreating(true)} onSample={openSample} onImport={setPending} />
      )}

      <GroupDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(created) => {
          setCreating(false);
          setQuery({ g: created.id, tab: null });
        }}
      />
      <ImportDialog
        pending={pending}
        onClose={() => setPending(null)}
        onImported={(id) => {
          setPending(null);
          setQuery({ g: id, tab: null });
        }}
      />
    </>
  );
}
