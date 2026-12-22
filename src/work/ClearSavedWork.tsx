"use client";

import { Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { removeKey, toast } from "@/kit";
import { clearGroups, undo, useGroups, useHydrated, useUnreadable } from "@/lib/store";
import { Dialog } from "@/parts/Dialog";
import { useLocale } from "@/use-locale";

/** The names of what the pages keep besides the groups. */
const DRAFTS = ["tabsplit.table", "tabsplit.entry"];

/** Deletes everything TabSplit has stored in this browser, after asking. */
export function ClearSavedWork() {
  useLocale();
  const ready = useHydrated();
  const count = useGroups().length + useUnreadable().length;
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const clear = () => {
    clearGroups();
    setAsking(false);
    void Promise.allSettled(DRAFTS.map(removeKey)).then(() => {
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
          <p style={{ marginTop: 12 }}>You can take it back until you close this page. After that only a file you have saved brings a group back.</p>
        </Dialog>
      )}
    </div>
  );
}
