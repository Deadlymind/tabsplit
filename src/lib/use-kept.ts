"use client";

import { useEffect } from "react";
import { type Draft, useDraft } from "@/kit";

/**
 * Work that is not finished, kept in this browser until it is. Once nothing is left that is worth keeping, because it
 * was saved, wiped or undone all the way back, what was stored goes as well and does not come up again after a reload.
 */
export function useKept<T>(name: string, value: T | null, restore: (value: T) => void): Draft {
  const draft = useDraft(name, value, restore);
  const { savedAt, forget } = draft;
  const isEmpty = value === null;
  useEffect(() => {
    if (isEmpty && savedAt !== null) void forget();
  }, [isEmpty, savedAt, forget]);
  return draft;
}
