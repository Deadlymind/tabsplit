"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useHydrated } from "@/lib/store";
import { Menu, MenuItem } from "@/parts/Menu";

export function ThemeButton() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  // The server cannot know the theme, so the first picture is always the sun.
  const dark = useHydrated() && resolvedTheme === "dark";
  const Icon = dark ? Moon : Sun;
  const chosen = theme ?? "system";
  return (
    <Menu label="Change theme" className="icon-button" button={<Icon size={21} strokeWidth={2} aria-hidden="true" />}>
      <MenuItem icon={Sun} checked={chosen === "light"} onSelect={() => setTheme("light")}>
        Light
      </MenuItem>
      <MenuItem icon={Moon} checked={chosen === "dark"} onSelect={() => setTheme("dark")}>
        Dark
      </MenuItem>
      <MenuItem icon={Monitor} checked={chosen === "system"} onSelect={() => setTheme("system")}>
        System
      </MenuItem>
    </Menu>
  );
}
