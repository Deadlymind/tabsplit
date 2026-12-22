"use client";

import { t } from "@/i18n";
import { useStored } from "@/lib/store";
import { useLocale } from "@/use-locale";

/** Stays for as long as the last change is only in this page. The message that says so first goes away by itself. */
export function NotStored() {
  useLocale();
  if (useStored()) return null;
  return (
    <div className="wrap not-stored">
      <p className="notice">{t("Could not save to this device. Storage may be full or blocked; export your groups to keep them.")}</p>
    </div>
  );
}
