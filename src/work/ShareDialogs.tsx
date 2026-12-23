"use client";

import { Copy, Share2 } from "lucide-react";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { locale, t } from "@/i18n";
import { copy } from "@/kit";
import { APP_PATH } from "@/lib/site";
import { chatText } from "@/lib/split/chat";
import { groupName } from "@/lib/split/presentation";
import { buildShareLink, SHARE_MAX_LENGTH } from "@/lib/split/share";
import type { Group } from "@/lib/split/types";
import { Dialog } from "@/parts/Dialog";
import { useLocale } from "@/use-locale";
import { saveBackup } from "./files";

const never = () => () => undefined;
const useCanShare = () => useSyncExternalStore(never, () => typeof navigator.share === "function", () => false);

async function handOn(data: ShareData) {
  try {
    await navigator.share(data);
  } catch {
    // Closed without choosing an app: nothing to say.
  }
}

/** The settlement in words, to be changed before it is sent. */
export function ChatDialog({ group, onClose }: { group: Group; onClose: () => void }) {
  const lang = useLocale();
  const id = useId();
  const mayShare = useCanShare();
  const [balances, setBalances] = useState(false);
  const [own, setOwn] = useState<{ lang: string; balances: boolean; text: string } | null>(null);
  // What was typed gives way when the text is asked for in another form.
  const text = own?.lang === lang && own.balances === balances ? own.text : chatText(group, balances);
  return (
    <Dialog
      title={t("Text for the group chat")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-main" data-autofocus="" onClick={() => void copy(text, t("Copied the text"))}>
            <Copy size={18} strokeWidth={2.2} aria-hidden="true" />
            <span>Copy the text</span>
          </button>
          {mayShare && (
            <button type="button" className="btn" onClick={() => void handOn({ text })}>
              <Share2 size={18} strokeWidth={2.2} aria-hidden="true" />
              <span>Send it with an app</span>
            </button>
          )}
        </>
      }
    >
      <div className="field">
        <label htmlFor={id}>Change it as you like</label>
        <textarea id={id} className="control chat-text" dir="auto" translate="no" rows={Math.min(14, text.split("\n").length + 1)} value={text} onChange={(event) => setOwn({ lang, balances, text: event.target.value })} />
      </div>
      <label className="switch dialog-switch">
        <input type="checkbox" role="switch" checked={balances} onChange={(event) => setBalances(event.target.checked)} />
        <span>
          <b>With the balance of everyone</b>
        </span>
      </label>
    </Dialog>
  );
}

/** A link that carries the whole group in itself. */
export function LinkDialog({ group, onClose }: { group: Group; onClose: () => void }) {
  useLocale();
  const id = useId();
  const mayShare = useCanShare();
  const link = useMemo(() => buildShareLink(group, `${window.location.origin}${APP_PATH}?look=new`), [group]);
  const count = (n: number) => n.toLocaleString(locale());
  return (
    <Dialog
      title={t("Share link")}
      onClose={onClose}
      footer={
        link.tooLong ? (
          <button type="button" className="btn btn-main" data-autofocus="" onClick={() => saveBackup(group)}>
            Save the file instead
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-main" data-autofocus="" onClick={() => void copy(link.url, t("Link copied"))}>
              <Copy size={18} strokeWidth={2.2} aria-hidden="true" />
              <span>Copy link</span>
            </button>
            {mayShare && (
              <button type="button" className="btn" onClick={() => void handOn({ title: groupName(group), url: link.url })}>
                <Share2 size={18} strokeWidth={2.2} aria-hidden="true" />
                <span>Send it with an app</span>
              </button>
            )}
          </>
        )
      }
    >
      <div className="dialog-text">
        <p>The whole group is packed into the link itself. Nothing is uploaded, because there is no server.</p>
        <p className="warning">Anyone who has this link can read everything in the group: names, expenses, amounts and notes. It cannot be taken back once it is sent.</p>
        <p>It shows the group as it is now. Send a new link after changes, and the others can merge it with their copy.</p>
      </div>
      {link.tooLong ? (
        <p className="problem">{t("This group is too big for a link ({length} characters, limit {limit}). Save it as a file and send that instead.", { length: count(link.length), limit: count(SHARE_MAX_LENGTH) })}</p>
      ) : (
        <div className="field">
          <label htmlFor={id}>Link</label>
          <textarea id={id} className="control link-text" dir="ltr" translate="no" readOnly rows={3} value={link.url} onFocus={(event) => event.target.select()} />
          <p className="hint">
            {t("{count} characters.", { count: count(link.length) })} {link.warn && t("Some chat and mail apps cut long links short. If it does not open on the other side, send the backup file instead.")}
          </p>
        </div>
      )}
    </Dialog>
  );
}
