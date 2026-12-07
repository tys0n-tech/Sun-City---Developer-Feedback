"use client";

interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

const STORAGE_PREFIX = "sc:cache:v2:";
const memoryCache = new Map<string, CacheEntry<unknown>>();

function readFromSessionStorage<T>(
  key: string,
  maxAgeMs: number,
): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry<T>;
    if (
      !entry ||
      typeof entry.updatedAt !== "number" ||
      Date.now() - entry.updatedAt > maxAgeMs
    ) {
      window.sessionStorage.removeItem(STORAGE_PREFIX + key);
      return null;
    }
    memoryCache.set(key, entry);
    return entry.data;
  } catch {
    return null;
  }
}

export function getClientCache<T>(key: string, maxAgeMs = 180_000): T | null {
  const entry = memoryCache.get(key);
  if (entry) {
    if (Date.now() - entry.updatedAt > maxAgeMs) {
      memoryCache.delete(key);
    } else {
      return entry.data as T;
    }
  }
  return readFromSessionStorage<T>(key, maxAgeMs);
}

export function setClientCache<T>(key: string, data: T): void {
  if (memoryCache.size > 120) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  const entry: CacheEntry<T> = { data, updatedAt: Date.now() };
  memoryCache.set(key, entry);

  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(entry);
      // Avoid filling sessionStorage quota with giant payloads
      if (serialized.length < 180_000) {
        window.sessionStorage.setItem(STORAGE_PREFIX + key, serialized);
      }
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
}

export function invalidateClientCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    if (typeof window !== "undefined") {
      try {
        const toRemove: string[] = [];
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const k = window.sessionStorage.key(i);
          if (k && k.startsWith(STORAGE_PREFIX)) toRemove.push(k);
        }
        for (const k of toRemove) window.sessionStorage.removeItem(k);
      } catch {
        // Ignore
      }
    }
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
  if (typeof window !== "undefined") {
    try {
      const targetPrefix = STORAGE_PREFIX + prefix;
      const toRemove: string[] = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith(targetPrefix)) toRemove.push(k);
      }
      for (const k of toRemove) window.sessionStorage.removeItem(k);
    } catch {
      // Ignore
    }
  }
}
