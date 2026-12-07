"use client";

interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

export function getClientCache<T>(key: string, maxAgeMs = 120_000): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.updatedAt > maxAgeMs) {
    memoryCache.delete(key);
    return null;
  }
  return entry.data as T;
}

export function setClientCache<T>(key: string, data: T): void {
  if (memoryCache.size > 120) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, { data, updatedAt: Date.now() });
}

export function invalidateClientCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    return;
  }
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}
