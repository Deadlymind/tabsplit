"use client";

import { useMemo, useSyncExternalStore } from "react";

const EVENT = "tabsplit:url";

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(EVENT, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(EVENT, listener);
  };
}

/**
 * The query string of the current page as reactive state. The app page keeps the open
 * group and tab there (`?g=…&tab=…`) so that the browser's back button works and a page
 * reload returns to the same screen. During prerendering it is empty.
 */
export function useQuery(): URLSearchParams {
  const search = useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
  return useMemo(() => new URLSearchParams(search), [search]);
}

/** Changes query parameters without a page load. `null` removes a parameter. */
export function setQuery(changes: Record<string, string | null>, options: { replace?: boolean } = {}) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (next === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
  if (options.replace) window.history.replaceState(null, "", next);
  else window.history.pushState(null, "", next);
  window.dispatchEvent(new Event(EVENT));
}
