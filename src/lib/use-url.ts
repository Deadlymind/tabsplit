"use client";

import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { APP_PATH } from "./site";

/** The four things an address of the workspace can say. */
export type Place = { g?: string; tab?: string; new?: string; sample?: string };

/** The address of the page, also after a link of the header has led back to it. Next follows changes of the history by itself. */
export const useQuery = (): URLSearchParams => useSearchParams();

export const hrefOf = (place: Place): string => {
  const query = new URLSearchParams(Object.entries(place).filter((pair): pair is [string, string] => Boolean(pair[1]))).toString();
  return query ? `${APP_PATH}?${query}` : APP_PATH;
};

/** Goes to another part of the workspace without loading the page again. The part of the address after # stays behind. */
export function goTo(place: Place, { replace = false } = {}) {
  const next = hrefOf(place);
  if (next === `${window.location.pathname}${window.location.search}`) return;
  if (replace) window.history.replaceState(null, "", next);
  else window.history.pushState(null, "", next);
  for (const tell of hashListeners) tell();
}

const hashListeners = new Set<() => void>();
const listen = (tell: () => void) => {
  hashListeners.add(tell);
  window.addEventListener("hashchange", tell);
  return () => {
    hashListeners.delete(tell);
    window.removeEventListener("hashchange", tell);
  };
};

/** What came after #, once it is out of the address. */
let held = "";
const hashNow = () => window.location.hash || held;

/** What stands after # in the address: a shared group travels there, and never reaches a server. */
export const useHash = (): string => useSyncExternalStore(listen, hashNow, () => "");

/** Takes it out of the address and of the history, so that nobody copies it by accident. The page keeps it. */
export function holdHash() {
  if (!window.location.hash) return;
  held = window.location.hash;
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
}

/** Forgets it. */
export function dropHash() {
  holdHash();
  held = "";
  for (const tell of hashListeners) tell();
}
