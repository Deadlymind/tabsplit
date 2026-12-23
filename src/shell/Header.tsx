"use client";

import { Menu as Lines } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useRef } from "react";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { LoadoutButton } from "@/kit";
import { APP_PATH, CLASSIC_KEY } from "@/lib/site";
import { SAMPLE_GROUP_ID } from "@/lib/split/sample";
import { PAGES } from "./pages";
import { ThemeButton } from "./ThemeButton";

const SHOWN = ["/app/", "/faq/"];

function Links({ pages, onFollow }: { pages: readonly (typeof PAGES)[number][]; onFollow?: () => void }) {
  const here = usePathname();
  return pages.map(({ href, title }) => (
    <Link key={href} href={href} aria-current={here === href ? "page" : undefined} onClick={onFollow}>
      {title}
    </Link>
  ));
}

/** Whether the classic design has saved a group of this id. */
function isInClassic(id: string): boolean {
  try {
    const { groups } = JSON.parse(localStorage.getItem(CLASSIC_KEY) ?? "") as { groups?: { id?: unknown }[] };
    return Boolean(groups?.some((group) => group?.id === id));
  } catch {
    return false;
  }
}

/**
 * Of a group it does not have, the classic design says that it is not on this device, as if it were gone. So the button
 * leads from there to the list of its groups, and from the example to its own.
 */
function toWhatItHas(event: MouseEvent) {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-design="classic"]');
  const id = new URLSearchParams(location.search).get("g");
  if (!link || !id || location.pathname !== APP_PATH || isInClassic(id)) return;
  event.stopPropagation();
  link.href = `${APP_PATH}?${id === SAMPLE_GROUP_ID ? "sample=1&" : ""}look=classic`;
  // Otherwise it opens in a tab of its own, and this one stays.
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  location.replace(link.href);
}

export function Header() {
  const menu = useRef<HTMLElement>(null);
  return (
    <header className="site-head" onClickCapture={toWhatItHas}>
      <a className="skip" href="#content">
        Skip to content
      </a>
      <div className="wrap">
        <Link href="/" className="brand" translate="no">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing that needs no resizing */}
          <img src="/kit/icons/tabsplit.svg" alt="" width={38} height={38} />
          TabSplit
        </Link>
        <nav className="site-nav" aria-label="Main">
          <Links pages={PAGES.filter(({ href }) => SHOWN.includes(href))} />
        </nav>
        <div className="site-tools">
          <DesignSwitch here="new" />
          <LanguageMenu />
          <ThemeButton />
          <div className="site-pages">
            <button type="button" className="icon-button" aria-label="Pages" title="Pages" popoverTarget="page-menu">
              <Lines size={22} strokeWidth={2} aria-hidden="true" />
            </button>
            {/* Next to its button, so that the Tab key leads from one to the other. */}
            <nav ref={menu} id="page-menu" popover="auto" className="menu page-menu" aria-label="Pages">
              <Links pages={PAGES} onFollow={() => menu.current?.hidePopover()} />
              <hr />
              <DesignSwitch here="new" row />
            </nav>
          </div>
          <LoadoutButton />
        </div>
      </div>
    </header>
  );
}
