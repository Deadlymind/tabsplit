"use client";

import { ThemeProvider } from "next-themes";
import { type ReactNode, useEffect } from "react";
import { Kit } from "@/kit";
import { PAGES } from "./pages";
import { steadyClicks } from "./steady-clicks";

/** What every page has around it: the theme, and the parts all Loadout apps share. */
export function Shell({ children }: { children: ReactNode }) {
  useEffect(() => void steadyClicks, []);
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      {children}
      <Kit app="tabsplit" pages={PAGES} />
    </ThemeProvider>
  );
}
