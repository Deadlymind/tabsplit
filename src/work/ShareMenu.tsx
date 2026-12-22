"use client";

import { DatabaseBackup, FileSpreadsheet, Link2, MessageSquareText, Printer, Share2, Sheet } from "lucide-react";
import type { Group } from "@/lib/split/types";
import { Menu, MenuItem } from "@/parts/Menu";
import { saveBackup, saveCsv, saveWorkbook } from "./files";

/** Every way out of the app, always in the same place. */
export function ShareMenu({ group, onChat, onLink }: { group: Group; onChat: () => void; onLink: () => void }) {
  return (
    <Menu
      className="btn btn-main share-button"
      button={
        <>
          <Share2 size={19} strokeWidth={2.2} aria-hidden="true" />
          <span>Share or save</span>
        </>
      }
    >
      <MenuItem icon={MessageSquareText} onSelect={onChat}>
        Text for the group chat
      </MenuItem>
      <MenuItem icon={Link2} onSelect={onLink}>
        Share link
      </MenuItem>
      <MenuItem icon={Printer} onSelect={() => window.print()}>
        Print or save as PDF
      </MenuItem>
      <hr />
      <MenuItem icon={Sheet} onSelect={() => void saveWorkbook(group)}>
        Workbook for Excel (XLSX)
      </MenuItem>
      <MenuItem icon={FileSpreadsheet} onSelect={() => void saveCsv(group)}>
        Table of entries (CSV)
      </MenuItem>
      <MenuItem icon={DatabaseBackup} onSelect={() => saveBackup(group)}>
        Backup of the group (JSON)
      </MenuItem>
    </Menu>
  );
}
