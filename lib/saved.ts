import { createContext, useContext, useCallback, useSyncExternalStore } from "react";
import { COMPARE_MAX } from "@/lib/compare";

// Browser storage: the compare list, and saved items for visitors. Signed-in saves go to the saved_items table
// (setSaved in lib/actions/catalog.ts, listMySaved in lib/data/catalog.ts).

export { COMPARE_MAX };
export const SAVED_PRODUCTS_KEY = "tulay.saved.products";
export const SAVED_SUPPLIERS_KEY = "tulay.saved.suppliers";
export const COMPARE_KEY = "tulay.compare";

const EVENT = "tulay:ids";
const EMPTY: string[] = [];

export function parseIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x): x is string => typeof x === "string"))];
  } catch {
    return [];
  }
}

export function toggleId(list: string[], id: string, max?: number): { list: string[]; full: boolean } {
  if (list.includes(id)) return { list: list.filter((x) => x !== id), full: false };
  if (max !== undefined && list.length >= max) return { list, full: true };
  return { list: [...list, id], full: false };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // private mode or quota: behave as if nothing was saved.
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  window.addEventListener(EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVENT, cb);
  };
}

// Cache per raw string so getSnapshot returns the same array reference until storage changes.
const cache = new Map<string, { raw: string | null; ids: string[] }>();
function snapshot(key: string): string[] {
  const raw = read(key);
  if (raw === null) return EMPTY;
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return hit.ids;
  const ids = parseIds(raw);
  cache.set(key, { raw, ids });
  return ids;
}

export const CompareOwner = createContext<string | null>(null);

export function useIdList(listKey: string) {
  const owner = useContext(CompareOwner);
  const key = owner && listKey === COMPARE_KEY ? COMPARE_KEY + "." + owner : listKey;
  const ids = useSyncExternalStore(
    subscribe,
    () => snapshot(key),
    () => EMPTY,
  );
  const has = useCallback((id: string) => ids.includes(id), [ids]);
  const toggle = useCallback(
    (id: string) => {
      const max = listKey === COMPARE_KEY ? COMPARE_MAX : undefined;
      const res = toggleId(snapshot(key), id, max);
      if (!res.full) write(key, res.list);
      return { full: res.full };
    },
    [key, listKey],
  );
  const clear = useCallback(() => write(key, []), [key]);
  return { ids, has, toggle, clear };
}
