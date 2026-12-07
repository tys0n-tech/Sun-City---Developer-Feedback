"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { usePresence } from "@/hooks/use-presence";
import { useNotifications } from "@/hooks/use-notifications";
import { useToast } from "@/components/ui/toast";
import { warmCoreCaches } from "@/lib/prefetch";
import { invalidateClientCache } from "@/lib/client-cache";
import {
  APP_BRAND_NAME,
  type PublicSystemSettings,
  type UserProfile,
} from "@/types/domain";

interface AppContextValue {
  user: UserProfile | null;
  setUser: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  settings: PublicSystemSettings | null;
  setSettings: React.Dispatch<React.SetStateAction<PublicSystemSettings | null>>;
  loadingSession: boolean;
  onlineUserIds: Set<string>;
  unreadNotifications: number;
  refreshSession: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  user: null,
  setUser: () => {},
  settings: null,
  setSettings: () => {},
  loadingSession: true,
  onlineUserIds: new Set(),
  unreadNotifications: 0,
  refreshSession: async () => {},
  refreshNotifications: async () => {},
  logout: async () => {},
});

const SESSION_STORAGE_KEY = "sc:session:v1";
const SESSION_TTL_MS = 10 * 60 * 1000;

interface CachedSession {
  user: UserProfile;
  settings: PublicSystemSettings | null;
  updatedAt: number;
}

function readCachedSession(): CachedSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedSession;
    if (
      !parsed?.user ||
      typeof parsed.updatedAt !== "number" ||
      Date.now() - parsed.updatedAt > SESSION_TTL_MS
    ) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedSession(
  user: UserProfile,
  settings: PublicSystemSettings | null,
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({ user, settings, updatedAt: Date.now() }),
    );
  } catch {
    // Ignore storage errors
  }
}

function clearCachedSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function AppProviders({
  children,
  initialUser = null,
  initialSettings = null,
}: {
  children: React.ReactNode;
  initialUser?: UserProfile | null;
  initialSettings?: PublicSystemSettings | null;
}) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [user, setUser] = useState<UserProfile | null>(initialUser);
  const [settings, setSettings] = useState<PublicSystemSettings | null>(
    initialSettings,
  );
  const [loadingSession, setLoadingSession] = useState(!initialUser);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (res.status === 401 || res.status === 403) {
        clearCachedSession();
        invalidateClientCache();
        setUser(null);
        router.replace("/login");
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: { user: UserProfile; settings: PublicSystemSettings };
      };
      if (json.data) {
        setUser(json.data.user);
        setSettings(json.data.settings);
        writeCachedSession(json.data.user, json.data.settings);
      }
    } finally {
      setLoadingSession(false);
    }
  }, [router]);

  useEffect(() => {
    if (initialUser) {
      writeCachedSession(initialUser, initialSettings);
      return;
    }
    const cached = readCachedSession();
    if (cached) {
      setUser(cached.user);
      setSettings(cached.settings);
      setLoadingSession(false);
    }
    void refreshSession();
  }, [initialSettings, initialUser, refreshSession]);

  useEffect(() => {
    if (user?.role) {
      warmCoreCaches(user.role);
    }
  }, [user?.role]);

  const onlineUserIds = usePresence(user);

  const handleNewNotif = useCallback(
    (n: { id: string; title: string; body: string; idea_id: string | null }) => {
      pushToast({
        variant: "notification",
        title: n.title,
        description: n.body,
        href: n.idea_id ? `/ideas/${n.idea_id}` : "/notifications",
      });
    },
    [pushToast],
  );

  const { unreadCount, refresh: refreshNotifications } = useNotifications(
    user,
    handleNewNotif,
  );

  const logout = useCallback(async () => {
    clearCachedSession();
    invalidateClientCache();
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    router.replace("/login");
    router.refresh();
  }, [router]);

  useEffect(() => {
    if (settings?.workspace_name) {
      document.title = settings.workspace_name || APP_BRAND_NAME;
    }
  }, [settings?.workspace_name]);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        settings,
        setSettings,
        loadingSession,
        onlineUserIds,
        unreadNotifications: unreadCount,
        refreshSession,
        refreshNotifications,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
