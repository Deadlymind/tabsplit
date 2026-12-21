"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { entryCount, groupName } from "@/lib/split/presentation";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  FileJson,
  FileSpreadsheet,
  FileUp,
  Link2,
  Pencil,
  Plus,
  Printer,
  Sheet,
  Trash2,
  UserMinus,
} from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { APP_PATH } from "@/lib/site";
import {
  entryRows,
  fileStem,
  groupSheets,
  toCsv,
  toXlsx,
} from "@/lib/split/export";
import {
  SHARE_MAX_LENGTH,
  buildShareLink,
  serializeGroup,
} from "@/lib/split/share";
import type { Group } from "@/lib/split/types";
import {
  addMember,
  memberInUse,
  removeMember,
  renameMember,
  restoreMember,
} from "@/lib/store";
import { readGroupFile, type PendingImport } from "./import-dialog";
import { Avatar, LiveMessage, GroupBadge, download, fieldClass } from "./shared";

function Card({
  title,
  text,
  children,
}: {
  title: string;
  text?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5">
      <h3 className="font-heading text-base font-bold">{title}</h3>
      {text && <p className="mt-0.5 text-sm text-muted-foreground">{text}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function MemberRow({
  group,
  memberId,
  index,
}: {
  group: Group;
  memberId: string;
  index: number;
}) {
  const member = group.members[index];
  const [name, setName] = useState(member.name);
  const [editing, setEditing] = useState(false);
  const used = memberInUse(group, memberId);

  function commit() {
    const value = name.trim();
    if (!value) setName(member.name);
    else if (group.members.some((m) => m.id !== memberId && m.name.toLowerCase() === value.toLowerCase())) {
      // Two people with one name cannot be told apart in the payer buttons or the settle-up list.
      toast.error(<LiveMessage render={() => t("There is already a {name} in this group.", { name: value })} />);
      setName(member.name);
    } else if (value !== member.name) {
      renameMember(group.id, memberId, value);
      toast.success(<LiveMessage render={() => t("Renamed to {name}", { name: value })} />);
    }
    setEditing(false);
  }

  return (
    <li className="flex min-h-14 items-center gap-3 px-3 py-1.5">
      <Avatar name={member.name} index={index} />
      {editing ? (
        <input
          className={fieldClass}
          value={name}
          maxLength={60}
          autoFocus
          aria-label={t("Name of {name}", { name: member.name })}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") {
              setName(member.name);
              setEditing(false);
            }
          }}
        />
      ) : (
        <span translate="no" className="min-w-0 flex-1 truncate font-medium">
          {member.name}
        </span>
      )}
      {!editing && (
        <Button
          variant="ghost"
          size="icon-lg"
          className="size-11 text-muted-foreground"
          aria-label={t("Rename {name}", { name: member.name })}
          onClick={() => setEditing(true)}
        >
          <Pencil />
        </Button>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={used ? 0 : -1}>
            <Button
              variant="ghost"
              size="icon-lg"
              className="size-11 text-muted-foreground"
              aria-label={
                used
                  ? t("{name} cannot be removed while entries mention them", { name: member.name })
                  : t("Remove {name}", { name: member.name })
              }
              disabled={used || group.members.length <= 1}
              onClick={() => {
                const removed = removeMember(group.id, memberId);
                if (removed) {
                  toast(<LiveMessage render={() => t("{name} removed", { name: removed.member.name })} />, {
                    duration: 8000,
                    action: {
                      label: "Undo",
                      onClick: () =>
                        restoreMember(group.id, removed.member, removed.index),
                    },
                  });
                }
              }}
            >
              <UserMinus />
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          {used
            ? "In use: appears in at least one entry"
            : "Remove from the group"}
        </TooltipContent>
      </Tooltip>
    </li>
  );
}

function ShareDialog({
  group,
  open,
  onClose,
}: {
  group: Group;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-md">
        <ShareBody group={group} />
      </DialogContent>
    </Dialog>
  );
}

/** Lives only while the dialog is mounted, so the link is built once and stays put while the dialog fades out. */
function ShareBody({ group }: { group: Group }) {
  const lang = useLocale();
  const [copied, setCopied] = useState(false);
  const link = useMemo(
    () => buildShareLink(group, `${window.location.origin}${APP_PATH}`),
    [group],
  );
  const field = useRef<HTMLTextAreaElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.url);
    } catch {
      field.current?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    toast.success("Link copied");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <div>
        <DialogTitle className="font-heading text-lg font-bold">
          Share link
        </DialogTitle>
        <DialogDescription translate="no" className="mt-1">
          {t("A snapshot of “{name}” packed into the link itself. There is no server, so nothing is uploaded.", { name: groupName(group) })}
        </DialogDescription>
      </div>
      <div className="flex gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p>
          <strong>Anyone with this link can see the whole group</strong>: names,
          expenses, amounts and notes. It is a copy from this moment and does
          not update; send a new link after changes, and the other person can
          merge it.
        </p>
      </div>
      {link.tooLong ? (
        <div className="rounded-xl border border-neg/40 bg-neg-soft p-3 text-sm text-neg">
          {t("This group is too big for a link ({length} characters, limit {limit}). Export the group as JSON and send the file instead.", {
            length: link.length.toLocaleString(lang),
            limit: SHARE_MAX_LENGTH.toLocaleString(lang),
          })}
        </div>
      ) : (
        <>
          <textarea dir="ltr"
            ref={field}
            readOnly
            rows={4}
            value={link.url}
            aria-label="Share link"
            className="num w-full resize-none rounded-lg border bg-muted/40 p-2.5 text-xs break-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            onFocus={(e) => e.currentTarget.select()}
          />
          <p className="text-xs text-muted-foreground">
            {t("{count} characters.", { count: link.length.toLocaleString(lang) })}
            {link.warn
              ? " Some chat and mail apps cut long links short. If it does not open on the other side, send the JSON file instead."
              : ""}
          </p>
          <Button
            className="h-11 w-full bg-brand text-base font-semibold text-brand-foreground hover:bg-brand/85"
            onClick={copy}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy link"}
          </Button>
        </>
      )}
    </>
  );
}

export function ManageTab({
  group,
  onEditDetails,
  onImport,
  onDeleteGroup,
}: {
  group: Group;
  onEditDetails: () => void;
  onImport: (pending: PendingImport) => void;
  onDeleteGroup: () => void;
}) {
  const [newName, setNewName] = useState("");
  const [sharing, setSharing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useLocale();
  const title = groupName(group);
  const stem = fileStem(title);

  function add() {
    const value = newName.trim();
    if (!value) return;
    if (
      group.members.some((m) => m.name.toLowerCase() === value.toLowerCase())
    ) {
      toast.error(<LiveMessage render={() => t("There is already a {name} in this group.", { name: value })} />);
      return;
    }
    addMember(group.id, value);
    setNewName("");
    toast.success(<LiveMessage render={() => t("{name} added", { name: value })} />);
  }

  const exportButton = "h-auto min-h-12 justify-start gap-2.5 px-3 py-2 text-start whitespace-normal [overflow-wrap:anywhere]";

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="Group">
        <div className="flex items-center gap-3">
          <GroupBadge group={group} />
          <div className="min-w-0 flex-1">
            <div translate="no" className="truncate font-medium">{title}</div>
            <div className="text-sm text-muted-foreground">
              {t("Balances in {currency}", { currency: group.currency })} · {entryCount(group.entries.length)}
            </div>
          </div>
          <Button
            variant="outline"
            className="h-11 px-3"
            onClick={onEditDetails}
          >
            <Pencil /> Edit
          </Button>
        </div>
      </Card>

      <Card
        title="People"
        text="Names only. Someone can be removed while no entry mentions them."
      >
        <ul className="divide-y rounded-xl border">
          {group.members.map((m, i) => (
            <MemberRow key={m.id} group={group} memberId={m.id} index={i} />
          ))}
        </ul>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            className={fieldClass}
            placeholder="Add a person"
            aria-label="Name of the person to add"
            value={newName}
            maxLength={60}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            className="h-11 px-3"
            disabled={!newName.trim()}
          >
            <Plus /> Add
          </Button>
        </form>
      </Card>

      <Card
        title="Share and back up"
        text="There is no server. To give someone the group, send them a link or a file; they can merge it with their copy."
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            className={exportButton}
            onClick={() => setSharing(true)}
          >
            <Link2 /> Create a share link
          </Button>
          <Button
            variant="outline"
            className={exportButton}
            onClick={() =>
              download(
                `${stem}.tabsplit.json`,
                serializeGroup(group),
                "application/json",
              )
            }
          >
            <FileJson /> Export group (JSON)
          </Button>
          <Button
            variant="outline"
            className={exportButton}
            onClick={() => fileInput.current?.click()}
          >
            <FileUp /> Import a group file
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              const imported = await readGroupFile(file);
              if (imported) onImport({ group: imported, source: "file" });
            }}
          />
        </div>
      </Card>

      <Card
        title="Spreadsheets and print"
        text="For your own records. These cannot be imported back; use the JSON file for that."
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            variant="outline"
            className={exportButton}
            onClick={() =>
              download(
                `${stem}.csv`,
                toCsv(entryRows(group)),
                "text/csv;charset=utf-8",
              )
            }
          >
            <Sheet /> Entries as CSV
          </Button>
          <Button
            variant="outline"
            className={exportButton}
            onClick={() =>
              download(
                `${stem}.xlsx`,
                toXlsx(groupSheets(group)) as BlobPart,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              )
            }
          >
            <FileSpreadsheet /> Workbook (XLSX)
          </Button>
          <Button
            variant="outline"
            className={exportButton}
            onClick={() => window.print()}
          >
            <Printer /> Print a summary
          </Button>
        </div>
      </Card>

      <Card
        title="Delete group"
        text="Removes the group from this device. Copies other people have are not affected."
      >
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="h-auto min-h-11 max-w-full px-4 whitespace-normal [overflow-wrap:anywhere]">
              <Trash2 /> <span translate="no">{t("Delete “{name}”", { name: title })}</span>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle><span translate="no">{t("Delete “{name}”?", { name: title })}</span></AlertDialogTitle>
              <AlertDialogDescription>
                {t("The group and its {entries} will be removed from this device.", { entries: entryCount(group.entries.length) })}{" "}
                {t("You can undo for a few seconds afterwards. Export the group first if you may want it back later.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep it</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={onDeleteGroup}>
                Delete group
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Card>

      <ShareDialog
        group={group}
        open={sharing}
        onClose={() => setSharing(false)}
      />
    </div>
  );
}
