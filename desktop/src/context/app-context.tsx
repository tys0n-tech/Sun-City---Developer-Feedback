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
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api";
import {
  ensureDesktopNotificationPermission,
  getNotificationSoundEnabled,
  sendDesktopNotification,
  setNotificationSoundEnabled,
} from "@/lib/desktop-notify";
import { useToast } from "@/components/ui";
import type { NotificationRow, UserProfile } from "@/lib/types";

interface AppContextValue {
  user: UserProfile | null;
  loading: boolean;
  unreadNotifications: number;
  recentNotifications: NotificationRow[];
  onlineUserIds: Set<string>;
  soundEnabled: boolean;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  toggleSound: () => void;
  markOneRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  testNotification: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshUnread: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue>({
  user: null,
  loading: true,
  unreadNotifications: 0,
  recentNotifications: [],
  onlineUserIds: new Set(),
  soundEnabled: true,
  sidebarCollapsed: false,
  toggleSidebar: () => {},
  toggleSound: () => {},
  markOneRead: async () => {},
  markAllRead: async () => {},
  testNotification: async () => {},
  refreshUser: async () => {},
  refreshUnread: async () => {},
  logout: async () => {},
});

const SIDEBAR_KEY = "suncity:sidebar-collapsed";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { pushToast } = useToast();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [recentNotifications, setRecentNotifications] = useState<NotificationRow[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    getNotificationSoundEnabled(),
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(SIDEBAR_KEY) === "1";
  });

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? "1" : "0");
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setNotificationSoundEnabled(next);
      return next;
    });
  }, []);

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
      setRecentNotifications([]);
      return;
    }
    try {
      const all = await fetchNotifications(user.id, "all");
      setRecentNotifications(all.slice(0, 15));
      setUnreadNotifications(all.filter((n) => !n.is_read).length);
    } catch {
      // Ignore transient errors
    }
  }, [user]);

  const markOneRead = useCallback(
    async (id: string) => {
      await markNotificationRead(id);
      setRecentNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
      );
      setUnreadNotifications((c) => Math.max(0, c - 1));
    },
    [],
  );

  const markAllRead = useCallback(async () => {
    if (!user) return;
    await markAllNotificationsRead(user.id);
    setRecentNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadNotifications(0);
  }, [user]);

  const testNotification = useCallback(async () => {
    await sendDesktopNotification(
      "Sun City - Developer Feedback",
      "ระบบแจ้งเตือน Desktop พร้อมใช้งานแล้ว! จะเด้งแจ้งเตือนทันทีเมื่อมีรีพอร์ต แชท หรือส่งกลับรีเช็ค",
    );
    pushToast({
      variant: "success",
      title: "ส่งการแจ้งเตือนทดสอบแล้ว",
      description: "หากไม่ได้ยินเสียงหรือเห็นแจ้งเตือน ให้เช็ค Focus Assist ของ Windows",
    });
  }, [pushToast]);

  useEffect(() => {
    void refreshUser();
    void ensureDesktopNotificationPermission();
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
          const n = payload.new as NotificationRow;
          setUnreadNotifications((c) => c + 1);
          setRecentNotifications((prev) => [n, ...prev.slice(0, 14)]);
          void sendDesktopNotification(
            n.title || "Sun City - การแจ้งเตือนใหม่",
            n.body || "",
          );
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
    setRecentNotifications([]);
  }, []);

  return (
    <AppContext.Provider
      value={{
        user,
        loading,
        unreadNotifications,
        recentNotifications,
        onlineUserIds,
        soundEnabled,
        sidebarCollapsed,
        toggleSidebar,
        toggleSound,
        markOneRead,
        markAllRead,
        testNotification,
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
