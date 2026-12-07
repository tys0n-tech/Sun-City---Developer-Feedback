"use client";

import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import type { UserProfile } from "@/types/domain";

export function usePresence(currentUser: UserProfile | null): Set<string> {
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUser || !isSupabaseConfigured()) return;

    const supabase = createBrowserSupabaseClient();
    const channel = supabase.channel("nexus:presence", {
      config: { presence: { key: currentUser.id } },
    });

    const syncOnline = () => {
      const state = channel.presenceState<{ userId: string }>();
      const ids = new Set<string>([currentUser.id]);
      for (const [key, presences] of Object.entries(state)) {
        if (key) ids.add(key);
        for (const p of presences) {
          if (p.userId) ids.add(p.userId);
        }
      }
      setOnlineUserIds(ids);
    };

    channel
      .on("presence", { event: "sync" }, syncOnline)
      .on("presence", { event: "join" }, syncOnline)
      .on("presence", { event: "leave" }, syncOnline)
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            userId: currentUser.id,
            displayName: currentUser.display_name,
            role: currentUser.role,
            onlineAt: new Date().toISOString(),
          });
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [currentUser]);

  return onlineUserIds;
}
