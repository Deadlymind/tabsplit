"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { groupName } from "@/lib/split/presentation";

import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CURRENCIES } from "@/lib/split/money";
import type { Group } from "@/lib/split/types";
import { createGroup, updateGroup } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Avatar, LiveMessage, GROUP_COLORS, GroupBadge, NativeSelect, fieldClass } from "./shared";

const EMOJI = ["🧾", "🏖️", "✈️", "🏠", "🍕", "🍻", "🎿", "🏕️", "🚗", "🎉", "💡", "🛒", "🎁", "⚽", "🐶", "🌍"];

/** Picks a likely currency from the device's region, falling back to US dollars. */
function defaultCurrency(): string {
  try {
    const region = new Intl.Locale(navigator.language).maximize().region ?? "";
    const byRegion: Record<string, string> = {
      US: "USD", GB: "GBP", CA: "CAD", AU: "AUD", NZ: "NZD", JP: "JPY", IN: "INR", CH: "CHF", SE: "SEK", NO: "NOK", DK: "DKK",
      PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", TR: "TRY", BR: "BRL", MX: "MXN", AR: "ARS", CL: "CLP", CO: "COP", ZA: "ZAR",
      AE: "AED", SA: "SAR", QA: "QAR", KW: "KWD", BH: "BHD", OM: "OMR", JO: "JOD", EG: "EGP", MA: "MAD", DZ: "DZD", TN: "TND",
      SG: "SGD", HK: "HKD", TW: "TWD", KR: "KRW", CN: "CNY", TH: "THB", MY: "MYR", ID: "IDR", PH: "PHP", VN: "VND", PK: "PKR",
      BD: "BDT", NG: "NGN", KE: "KES", IL: "ILS", UA: "UAH", IS: "ISK", PE: "PEN",
    };
    const euro = ["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK", "BG"];
    return byRegion[region] ?? (euro.includes(region) ? "EUR" : "USD");
  } catch {
    return "USD";
  }
}

export function GroupDialog({
  open,
  group,
  onClose,
  onCreated,
}: {
  open: boolean;
  /** When given, the dialog edits this group's details (members are managed on the Group tab). */
  group?: Group;
  onClose: () => void;
  onCreated?: (group: Group) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-dvh overflow-y-auto sm:max-w-md">
        {open && <GroupForm group={group} onClose={onClose} onCreated={onCreated} />}
      </DialogContent>
    </Dialog>
  );
}

function GroupForm({ group, onClose, onCreated }: { group?: Group; onClose: () => void; onCreated?: (group: Group) => void }) {
  const id = useId();
  useLocale();
  const [name, setName] = useState(group?.name ?? "");
  const [currency, setCurrency] = useState(() => group?.currency ?? defaultCurrency());
  const [emoji, setEmoji] = useState(group?.emoji ?? "🧾");
  const [color, setColor] = useState(group?.color ?? "lime");
  const [members, setMembers] = useState<string[]>([]);
  const [memberName, setMemberName] = useState("");
  const locked = !!group && group.entries.length > 0;

  function addMember() {
    const value = memberName.trim();
    if (!value) return;
    if (members.some((m) => m.toLowerCase() === value.toLowerCase())) {
      toast.error(<LiveMessage render={() => t("{name} is already in the list.", { name: value })} />);
      return;
    }
    setMembers([...members, value]);
    setMemberName("");
  }

  function submit() {
    if (group) {
      updateGroup(group.id, { name: name.trim() || group.name, emoji, color, ...(locked ? {} : { currency }) });
      toast.success("Group updated");
      onClose();
      return;
    }
    const pending = memberName.trim();
    const all = pending && !members.some((m) => m.toLowerCase() === pending.toLowerCase()) ? [...members, pending] : members;
    if (all.length < 2) {
      toast.error("Add at least two people to split between.");
      return;
    }
    const created = createGroup({ name, currency, emoji, color, members: all });
    toast.success(<LiveMessage render={() => t("{name} created", { name: created.name })} />);
    onCreated?.(created);
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div>
        <DialogTitle className="font-heading text-lg font-bold">{group ? "Group details" : "New group"}</DialogTitle>
        <DialogDescription className="mt-1">{group ? "Change the name, look or currency." : "A trip, a flat, a dinner: anything you share costs for."}</DialogDescription>
      </div>

      <div className="flex items-center gap-3">
        <GroupBadge group={{ emoji, color }} className="size-14 text-3xl" />
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-name`} className="mb-1 block text-xs text-muted-foreground">
            Name
          </label>
          <input id={`${id}-name`} className={fieldClass} placeholder="e.g. Lisbon trip" value={group ? groupName({ id: group.id, name }) : name} maxLength={80} autoFocus onChange={(e) => setName(e.target.value)} />
        </div>
      </div>

      <div>
        <div className="mb-1.5 text-xs text-muted-foreground" id={`${id}-emoji`}>
          Emoji
        </div>
        <div role="radiogroup" aria-labelledby={`${id}-emoji`} className="grid grid-cols-8 gap-1">
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              role="radio"
              aria-checked={emoji === e}
              aria-label={e}
              onClick={() => setEmoji(e)}
              className={cn("flex aspect-square items-center justify-center rounded-lg text-xl outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50", emoji === e && "bg-muted ring-2 ring-foreground")}
            >
              {e}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_8.5rem] gap-3">
        <div>
          <div className="mb-1.5 text-xs text-muted-foreground" id={`${id}-color`}>
            Colour
          </div>
          <div role="radiogroup" aria-labelledby={`${id}-color`} className="flex flex-wrap gap-1.5">
            {Object.entries(GROUP_COLORS).map(([key, value]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={color === key}
                aria-label={key}
                onClick={() => setColor(key)}
                className={cn("size-9 rounded-full outline-none ring-offset-2 ring-offset-popover focus-visible:ring-3 focus-visible:ring-ring/60", color === key && "ring-2 ring-foreground")}
                style={{ backgroundColor: value }}
              />
            ))}
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-currency`} className="mb-1.5 block text-xs text-muted-foreground">
            Currency
          </label>
          <NativeSelect id={`${id}-currency`} value={currency} disabled={locked} onChange={(e) => setCurrency(e.target.value)}>
            {!CURRENCIES.some((c) => c.code === currency) && <option value={currency}>{currency}</option>}
            {CURRENCIES.map((c) => (
              <option translate="no" key={c.code} value={c.code}>
                {c.code} · {t(c.name)}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      {locked && <p className="-mt-2 text-xs text-muted-foreground">The currency is fixed once a group has entries, because balances are kept in it.</p>}

      {!group && (
        <div>
          <label htmlFor={`${id}-member`} className="mb-1 block text-xs text-muted-foreground">
            People
          </label>
          {members.length > 0 && (
            <ul className="mb-2 flex flex-wrap gap-1.5">
              {members.map((m, i) => (
                <li key={m} className="flex h-9 items-center gap-1.5 rounded-full border pr-1 pl-1 text-sm">
                  <Avatar name={m} index={i} className="size-7 text-[11px]" />
                  <bdi translate="no">{m}</bdi>
                  <button type="button" className="flex size-7 items-center justify-center rounded-full text-muted-foreground hover:bg-muted" aria-label={t("Remove {name}", { name: m })} onClick={() => setMembers(members.filter((x) => x !== m))}>
                    <X className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              id={`${id}-member`}
              className={fieldClass}
              placeholder={members.length === 0 ? "Your name" : "Add another name"}
              value={memberName}
              maxLength={60}
              enterKeyHint="next"
              onChange={(e) => setMemberName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && memberName.trim()) {
                  e.preventDefault();
                  addMember();
                }
              }}
            />
            <Button type="button" variant="outline" className="h-11 px-3" onClick={addMember} disabled={!memberName.trim()}>
              <Plus /> Add
            </Button>
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">Names only. Nobody needs an account, and you can add people later.</p>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" className="h-11 px-4" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" className="h-11 bg-brand px-5 text-base font-semibold text-brand-foreground hover:bg-brand/85">
          {group ? "Save" : "Create group"}
        </Button>
      </div>
    </form>
  );
}
