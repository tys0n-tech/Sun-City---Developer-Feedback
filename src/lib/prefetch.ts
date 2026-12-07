"use client";

import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { RoleSlug } from "@/types/database";

const inFlight = new Set<string>();

async function warmJson(
  cacheKey: string,
  url: string,
  extract: (json: Record<string, unknown>) => unknown,
  maxAgeMs = 45_000,
) {
  if (getClientCache(cacheKey, maxAgeMs) || inFlight.has(cacheKey)) return;
  inFlight.add(cacheKey);
  try {
    const res = await fetch(url);
    if (!res.ok) return;
    const json = (await res.json()) as Record<string, unknown>;
    const val = extract(json);
    if (val !== undefined) {
      setClientCache(cacheKey, val);
    }
  } catch {
    // Silent background prefetch
  } finally {
    inFlight.delete(cacheKey);
  }
}

export function prefetchRouteData(href: string, role?: RoleSlug): void {
  if (href === "/dashboard") {
    void warmJson("dashboard", "/api/dashboard", (j) => j.data);
  } else if (href === "/ideas") {
    void warmJson(
      "ideas::::::latest:1",
      "/api/ideas?sort=latest&page=1&limit=18",
      (j) => j.data,
    );
    void warmJson(
      "categories",
      "/api/categories",
      (j) => (j.data as { categories?: unknown } | undefined)?.categories,
    );
    void warmJson(
      "developers",
      "/api/users/directory?role=developer",
      (j) => (j.data as { users?: unknown } | undefined)?.users,
    );
  } else if (href === "/my-ideas") {
    void warmJson(
      "my-ideas:mine",
      "/api/ideas?scope=mine&limit=50",
      (j) => (j.data as { ideas?: unknown } | undefined)?.ideas,
    );
  } else if (href === "/notifications") {
    void warmJson(
      "notifications:all",
      "/api/notifications?filter=all&limit=80",
      (j) => (j.data as { notifications?: unknown } | undefined)?.notifications,
    );
  } else if (href === "/admin/users" && role === "super_admin") {
    void warmJson(
      "admin:users:::",
      "/api/admin/users",
      (j) => (j.data as { users?: unknown } | undefined)?.users,
    );
  } else if (href === "/admin/settings" && role === "super_admin") {
    void warmJson("admin:settings", "/api/admin/settings", (j) => j.data);
    void warmJson(
      "categories:all",
      "/api/categories?includeInactive=true",
      (j) => (j.data as { categories?: unknown } | undefined)?.categories,
    );
  } else if (href === "/admin/activity-logs" && role === "super_admin") {
    void warmJson(
      "admin:logs:::1",
      "/api/admin/activity-logs?page=1&limit=30",
      (j) => j.data,
    );
  }
}

export function prefetchIdea(id: string): void {
  if (!id) return;
  void warmJson(
    `idea:${id}`,
    `/api/ideas/${id}`,
    (j) => (j.data as { idea?: unknown } | undefined)?.idea,
  );
}

export function warmCoreCaches(role: RoleSlug): void {
  if (typeof window === "undefined") return;
  const run = () => {
    prefetchRouteData("/dashboard", role);
    prefetchRouteData("/ideas", role);
    prefetchRouteData("/my-ideas", role);
    prefetchRouteData("/notifications", role);
    if (role === "super_admin") {
      prefetchRouteData("/admin/users", role);
      prefetchRouteData("/admin/settings", role);
      prefetchRouteData("/admin/activity-logs", role);
    }
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 200 });
  } else {
    setTimeout(run, 50);
  }
}
