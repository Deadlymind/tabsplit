"use client";

import { t } from "@/i18n";
import type { Group } from "@/lib/split/types";
import { useStored } from "@/lib/store";
import { useLocale } from "@/use-locale";
import { saveBackup } from "./files";

/** Stays for as long as the last change is only in this page, with the way to keep it nevertheless. */
export function NotStored({ group }: { group?: Group }) {
  useLocale();
  if (useStored()) return null;
  return (
    <div className="wrap not-stored">
      <div className="notice notice-do">
        <p>{t("Could not save to this device. Storage may be full or blocked; export your groups to keep them.")}</p>
        {group && (
          <button type="button" className="btn btn-small" onClick={() => saveBackup(group)}>
            Save a backup of the group
          </button>
        )}
      </div>
    </div>
  );
}
