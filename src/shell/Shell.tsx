"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { Kit } from "@/kit";
import { PAGES } from "./pages";

/** What every page has around it: the theme, and the parts all Loadout apps share. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      {children}
      <Kit app="tabsplit" pages={PAGES} />
    </ThemeProvider>
  );
}
