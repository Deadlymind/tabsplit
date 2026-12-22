"use client";

import { ChartPie, Handshake, type LucideIcon, Plus, ReceiptText, UsersRound } from "lucide-react";
import { useEffect, useRef } from "react";
import { t } from "@/i18n";
import { Go } from "@/parts/Go";
import { useLocale } from "@/use-locale";

export type Tab = "activity" | "settle" | "insights" | "group";
const TABS: readonly { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "activity", label: "Slips", icon: ReceiptText },
  { id: "settle", label: "Settle up", icon: Handshake },
  { id: "insights", label: "Spending", icon: ChartPie },
  { id: "group", label: "Group", icon: UsersRound },
];

/** The part of the address, also as earlier versions wrote it. */
export const tabOf = (text: string | null): Tab => (text === "balances" ? "settle" : (TABS.find((tab) => tab.id === text)?.id ?? "activity"));

/** The parts of a group. On a phone they are a bar at the bottom of the screen, with the button for a new entry. */
export function Tabs({ groupId, tab, onAdd }: { groupId: string; tab: Tab; onAdd: () => void }) {
  useLocale();
  const nav = useRef<HTMLElement>(null);
  const shown = useRef(tab);

  // Another part begins at its beginning, also when the last one was read to its end.
  useEffect(() => {
    if (shown.current === tab) return;
    shown.current = tab;
    const at = nav.current?.nextElementSibling;
    if (at && at.getBoundingClientRect().top < 0) at.scrollIntoView({ block: "start", behavior: "instant" });
  }, [tab]);

  return (
    <nav ref={nav} className="tabs" aria-label="Group sections">
      <ul className="wrap">
        {TABS.map(({ id, label, icon: Icon }) => (
          <li key={id} data-tab={id}>
            <Go to={{ g: groupId, tab: id === "activity" ? "" : id }} stay aria-current={id === tab ? "page" : undefined}>
              <Icon size={22} strokeWidth={2} aria-hidden="true" />
              <span>{t(label)}</span>
            </Go>
          </li>
        ))}
        <li className="tabs-add">
          <button type="button" aria-label={t("Add an expense")} title={t("Add an expense")} onClick={onAdd}>
            <Plus size={28} strokeWidth={2.6} aria-hidden="true" />
          </button>
        </li>
      </ul>
    </nav>
  );
}
