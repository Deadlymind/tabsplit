"use client";

import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { removeKey, toast } from "@/kit";
import { SAMPLE_GROUP_ID } from "@/lib/split/sample";
import { clearGroups, getGroups, undo, useCountInClassic, useCountOfAll, useHydrated } from "@/lib/store";
import { Dialog } from "@/parts/Dialog";
import { useLocale } from "@/use-locale";
import { draftsOf, newGroupDraft } from "./files";

/** Deletes everything TabSplit has stored in this browser, after asking. That of the classic design as well, and it says so. */
export function ClearSavedWork() {
  useLocale();
  const ready = useHydrated();
  const count = useCountOfAll();
  const there = useCountInClassic();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const clear = () => {
    // Besides the groups: the table of the front page, and what was begun and not finished.
    const drafts = ["tabsplit.table", newGroupDraft, ...[SAMPLE_GROUP_ID, ...getGroups().map((group) => group.id)].flatMap(draftsOf)];
    clearGroups();
    setAsking(false);
    void Promise.allSettled(drafts.map((name) => removeKey(name))).then(() => {
      toast.success(t("Cleared the saved work"), count ? { action: { label: t("Undo"), onClick: () => undo() } } : undefined);
      button.current?.focus();
    });
  };
  return (
    <div className="clear-work">
      <p translate="no">{!ready || count === 0 ? t("There are no groups in this browser.") : plural(count, "There is {count} group in this browser.", "There are {count} groups in this browser.")}</p>
      <button ref={button} type="button" className="btn btn-small" onClick={() => setAsking(true)}>
        <Trash2 size={18} strokeWidth={2.1} aria-hidden="true" />
        Clear saved work
      </button>
      {asking && (
        <Dialog
          title={t("Clear saved work")}
          onClose={() => setAsking(false)}
          footer={
            <>
              <button type="button" className="btn btn-main" onClick={clear}>
                Clear everything
              </button>
              <button type="button" className="btn" onClick={() => setAsking(false)}>
                Keep it
              </button>
            </>
          }
        >
          <p translate="no">{count ? plural(count, "This removes {count} group from this browser, and everything you have started and not finished.", "This removes {count} groups from this browser, and everything you have started and not finished.") : t("This removes everything you have started and not finished.")}</p>
          {there >= 0 && <p style={{ marginTop: 12 }}>The classic design loses them as well.</p>}
          {count > 0 && <p style={{ marginTop: 12 }}>You can bring the groups back until you close this page. After that, only a file you have saved does.</p>}
        </Dialog>
      )}
    </div>
  );
}
