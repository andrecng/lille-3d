"use client";

import { useCallback, useSyncExternalStore } from "react";
import { DEFAULT_EXTRA_FRIENDS } from "@/lib/gamification";

// Amis ajoutés (hors coéquipiers), par élève, persistés dans le navigateur.
const KEY = "odyssee_friends_v1";
const listeners = new Set<() => void>();
const EMPTY: Record<string, string[]> = {};

let cachedRaw: string | null | undefined;
let cachedValue: Record<string, string[]> = EMPTY;

function read(): Record<string, string[]> {
  if (typeof window === "undefined") return EMPTY;
  const raw = window.localStorage.getItem(KEY);
  if (raw === cachedRaw) return cachedValue;
  cachedRaw = raw;
  try {
    cachedValue = raw ? (JSON.parse(raw) as Record<string, string[]>) : EMPTY;
  } catch {
    cachedValue = EMPTY;
  }
  return cachedValue;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function write(next: Record<string, string[]>) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* quota */
  }
  listeners.forEach((l) => l());
}

export function useAddedFriends(selfId: string) {
  const all = useSyncExternalStore(subscribe, read, () => EMPTY);
  const added = all[selfId] ?? DEFAULT_EXTRA_FRIENDS;

  const toggle = useCallback(
    (friendId: string) => {
      const current = read()[selfId] ?? DEFAULT_EXTRA_FRIENDS;
      const next = current.includes(friendId)
        ? current.filter((x) => x !== friendId)
        : [...current, friendId];
      write({ ...read(), [selfId]: next });
    },
    [selfId]
  );

  return { added, toggle };
}
