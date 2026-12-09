import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  fetchCurrentProfile,
  fetchNotifications,
  logoutUser,
} from "@/lib/api";
import { useToast } from "@/components/ui";
import type { UserProfile } from "@/lib/types";

interface AppContextValue {
  user: UserProfile | null;
  loading: boolean;
  unreadNotifications: number;
  onlineUserIds: Set<string>;
  refreshUser: () => Promise<void>;
  refreshUnread: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  user: null,
  loading: true,
  unreadNotifications: 0,
  onlineUserIds: new Set(),
  refreshUser: async () => {},
  refreshUnread: async () => {},
  logout: async () => {},
});

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { pushToast } = useToast();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  const refreshUser = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    try {
      const profile = await fetchCurrentProfile();
      setUser(profile);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const unread = await fetchNotifications(user.id, "unread");
      setUnreadNotifications(unread.length);
    } catch {
      // Ignore transient errors
    }
  }, [user]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (!user || !isSupabaseConfigured()) return;
    void refreshUnread();

    const sb = getSupabase();
    const notifChannel = sb
      .channel(`desktop-notifs-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${user.id}`,
        },
        (payload) => {
          const n = payload.new as { title?: string; body?: string };
          setUnreadNotifications((c) => c + 1);
          pushToast({
            variant: "info",
            title: n.title || "การแจ้งเตือนใหม่",
            description: n.body,
          });
        },
      )
      .subscribe();

    const presenceChannel = sb.channel("suncity-online-presence", {
      config: { presence: { key: user.id } },
    });
    presenceChannel
      .on("presence", { event: "sync" }, () => {
        const state = presenceChannel.presenceState();
        setOnlineUserIds(new Set(Object.keys(state)));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await presenceChannel.track({
            userId: user.id,
            onlineAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      void sb.removeChannel(notifChannel);
      void sb.removeChannel(presenceChannel);
    };
  }, [user, refreshUnread, pushToast]);

  const logout = useCallback(async () => {
    await logoutUser().catch(() => {});
    setUser(null);
    setUnreadNotifications(0);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        loading,
        unreadNotifications,
        onlineUserIds,
        refreshUser,
        refreshUnread,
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
