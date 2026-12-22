"use client";

import type { ComponentProps, MouseEvent } from "react";
import { goTo, hrefOf, type Place } from "@/lib/use-url";

type Props = Omit<ComponentProps<"a">, "href"> & {
  to: Place;
  /** Leave the page where it is scrolled to. */
  stay?: boolean;
};

/** A link to another part of the workspace. It opens in place, and in a new tab when somebody asks for one. */
export function Go({ to, stay = false, onClick, ...link }: Props) {
  return (
    <a
      {...link}
      href={hrefOf(to)}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        goTo(to);
        if (!stay) window.scrollTo({ top: 0, behavior: "instant" });
      }}
    />
  );
}
