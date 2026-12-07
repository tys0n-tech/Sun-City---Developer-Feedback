"use client";

import { useCallback, useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import type { NotificationDTO, UserProfile } from "@/types/domain";

export function useNotifications(
  currentUser: UserProfile | null,
  onNewNotification?: (notification: {
    id: string;
    title: string;
    body: string;
    idea_id: string | null;
  }) => void,
) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [latest, setLatest] = useState<NotificationDTO[]>([]);

  const refresh = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await fetch("/api/notifications?limit=20");
      if (!res.ok) return;
      const json = (await res.json()) as {
        data?: { notifications: NotificationDTO[]; unreadCount: number };
      };
      if (json.data) {
        setLatest(json.data.notifications);
        setUnreadCount(json.data.unreadCount);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    void refresh();

    if (!isSupabaseConfigured()) return;

    const supabase = createBrowserSupabaseClient();
    const channel = supabase
      .channel(`nexus:notifications:${currentUser.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${currentUser.id}`,
        },
        (payload) => {
          const row = payload.new as {
            id: string;
            title: string;
            body: string;
            idea_id: string | null;
          };
          setUnreadCount((c) => c + 1);
          onNewNotification?.(row);
          void refresh();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${currentUser.id}`,
        },
        () => {
          void refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [currentUser, onNewNotification, refresh]);

  return { unreadCount, latest, refresh, setUnreadCount };
}
