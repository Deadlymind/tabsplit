"use client";

import { Check, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { createContext, type KeyboardEvent, type ReactNode, use, useEffect, useId, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { useHydrated } from "@/lib/store";

const CloseMenu = createContext<() => void>(() => undefined);
const GAP = 6;

/** Puts a pop-up next to its button and keeps it inside the window. */
function placeBeside(popup: HTMLElement, button: HTMLElement): void {
  const at = button.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = popup;
  const leftwards = document.documentElement.dir === "rtl";
  // It lines up with the edge of the button that leaves more room.
  const fromStart = leftwards ? at.right - width : at.left;
  const fromEnd = leftwards ? at.left : at.right - width;
  const fits = (left: number) => left >= 8 && left + width <= innerWidth - 8;
  const left = fits(fromStart) ? fromStart : fits(fromEnd) ? fromEnd : Math.max(8, Math.min(fromStart, innerWidth - width - 8));
  const below = at.bottom + GAP;
  const top = below + height <= innerHeight - 8 || at.top < height + GAP + 8 ? Math.min(below, Math.max(8, innerHeight - height - 8)) : at.top - GAP - height;
  popup.style.left = `${left}px`;
  popup.style.top = `${top}px`;
}

interface MenuProps {
  /** Says what the button opens. Left out when the button shows a text. */
  label?: string;
  button: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A button with a list of actions. The browser closes it on Escape, on a click elsewhere, and gives the focus back. */
export function Menu({ label, button, className = "btn", children }: MenuProps) {
  const id = useId();
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const ready = useHydrated();
  const items = () => [...(popup.current?.querySelectorAll<HTMLElement>("[role^=menuitem]:not(:disabled)") ?? [])];

  // It goes along with its button when the page scrolls, and closes when the button is out of sight.
  useEffect(() => {
    if (!open) return;
    const follow = (event: Event) => {
      const [list, from] = [popup.current, trigger.current];
      if (!list || !from || event.target === list) return;
      const { top, bottom } = from.getBoundingClientRect();
      if (bottom < 0 || top > innerHeight) list.hidePopover();
      else placeBeside(list, from);
    };
    window.addEventListener("scroll", follow, { capture: true, passive: true });
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("scroll", follow, { capture: true });
      window.removeEventListener("resize", follow);
    };
  }, [open]);

  const move = (event: KeyboardEvent) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 }[event.key];
    if (to === undefined) {
      if (event.key === "Tab") popup.current?.hidePopover();
      return;
    }
    event.preventDefault();
    list[(to + list.length) % list.length]?.focus();
  };

  return (
    <>
      <button ref={trigger} type="button" className={className} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} popoverTarget={id} data-once="">
        {button}
      </button>
      {ready &&
        // At the end of the page, so that nothing around the button can cut it off or restyle it.
        createPortal(
          <div
            ref={popup}
            id={id}
            popover="auto"
            role="menu"
            tabIndex={-1}
            aria-label={label}
            className="menu"
            onKeyDown={move}
            // Filled before it is shown, so that it can be measured, and only visible once it has its place.
            onBeforeToggle={(event) => {
              if (event.newState !== "open") return;
              event.currentTarget.style.visibility = "hidden";
              flushSync(() => setOpen(true));
            }}
            onToggle={(event) => {
              const opened = event.newState === "open";
              setOpen(opened);
              if (!opened || !trigger.current) return;
              placeBeside(event.currentTarget, trigger.current);
              event.currentTarget.style.visibility = "";
              items()[0]?.focus();
            }}
          >
            {open && <CloseMenu value={() => popup.current?.hidePopover()}>{children}</CloseMenu>}
          </div>,
          document.body,
        )}
    </>
  );
}

/** An item that leads to a page. */
export function MenuLink({ href, current, children }: { href: string; current?: boolean; children: ReactNode }) {
  const close = use(CloseMenu);
  return (
    <Link role="menuitem" href={href} tabIndex={-1} aria-current={current ? "page" : undefined} onClick={close}>
      <span style={{ flex: 1 }}>{children}</span>
      {current && <Check size={17} strokeWidth={2.2} aria-hidden="true" />}
    </Link>
  );
}

interface ItemProps {
  children: ReactNode;
  icon?: LucideIcon;
  /** For a list with one choice: whether this is the chosen one. */
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export function MenuItem({ children, icon: Icon, checked, danger, disabled, onSelect }: ItemProps) {
  const close = use(CloseMenu);
  return (
    <button
      type="button"
      role={checked === undefined ? "menuitem" : "menuitemradio"}
      aria-checked={checked}
      tabIndex={-1}
      disabled={disabled}
      className={danger ? "danger" : undefined}
      onClick={() => {
        close();
        onSelect();
      }}
    >
      {Icon && <Icon size={18} strokeWidth={1.9} aria-hidden="true" />}
      <span style={{ flex: 1 }}>{children}</span>
      {checked && <Check size={17} strokeWidth={2.2} aria-hidden="true" />}
    </button>
  );
}
