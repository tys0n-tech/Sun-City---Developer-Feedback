"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { UserAvatar } from "@/components/ui/avatar";
import { formatRelativeTimeTh } from "@/lib/format";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { NotificationDTO } from "@/types/domain";

export default function NotificationsPage() {
  const router = useRouter();
  const { refreshNotifications } = useApp();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<NotificationDTO[]>(
    () => getClientCache<NotificationDTO[]>("notifications:all") ?? [],
  );
  const [loading, setLoading] = useState(
    () => !getClientCache<NotificationDTO[]>("notifications:all"),
  );
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    const key = `notifications:${filter}`;
    const hit = getClientCache<NotificationDTO[]>(key);
    if (hit) {
      setItems(hit);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/notifications?filter=${filter}&limit=80`);
      const json = (await res.json()) as {
        data?: { notifications: NotificationDTO[] };
      };
      if (json.data?.notifications) {
        setClientCache(key, json.data.notifications);
        setItems(json.data.notifications);
      }
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleOpen = async (item: NotificationDTO) => {
    if (!item.is_read) {
      await fetch(`/api/notifications/${item.id}/read`, {
        method: "PATCH",
      }).catch(() => {});
      setItems((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n)),
      );
      await refreshNotifications();
    }
    if (item.idea_id) {
      router.push(`/ideas/${item.idea_id}`);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await fetch("/api/notifications/read-all", { method: "POST" });
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      await refreshNotifications();
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
            ศูนย์การแจ้งเตือน
          </h1>
          <p className="mt-1 text-sm text-[#86868B]">
            แจ้งเตือนแบบ Real-time สำหรับข้อเสนอใหม่ การตอบกลับ การเปลี่ยนสถานะ และการแท็ก @mention
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          loading={markingAll}
          onClick={() => void handleMarkAllRead()}
        >
          <CheckCheck className="h-4 w-4" /> อ่านทั้งหมดแล้ว
        </Button>
      </div>

      <div className="inline-flex rounded-[14px] border border-[#E5E5EA] bg-white p-1">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-[10px] px-4 py-1.5 text-xs font-medium cursor-pointer ${
            filter === "all"
              ? "bg-[#007AFF] text-white"
              : "text-[#6E6E73] hover:text-[#1D1D1F]"
          }`}
        >
          ทั้งหมด
        </button>
        <button
          type="button"
          onClick={() => setFilter("unread")}
          className={`rounded-[10px] px-4 py-1.5 text-xs font-medium cursor-pointer ${
            filter === "unread"
              ? "bg-[#007AFF] text-white"
              : "text-[#6E6E73] hover:text-[#1D1D1F]"
          }`}
        >
          ยังไม่ได้อ่าน
        </button>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 rounded-[16px]" />
          <Skeleton className="h-20 rounded-[16px]" />
          <Skeleton className="h-20 rounded-[16px]" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="ไม่มีการแจ้งเตือน"
          description={
            filter === "unread"
              ? "คุณอ่านการแจ้งเตือนทั้งหมดครบแล้ว"
              : "เมื่อมีกิจกรรมใหม่ในระบบ การแจ้งเตือนจะปรากฏที่นี่ทันที"
          }
        />
      ) : (
        <Card className="overflow-hidden divide-y divide-[#F2F2F7]">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => void handleOpen(item)}
              className={`flex w-full items-start gap-3.5 px-5 py-4 text-left transition-colors hover:bg-[#F5F5F7]/70 cursor-pointer ${
                !item.is_read ? "bg-[#007AFF]/[0.035]" : "bg-white"
              }`}
            >
              <UserAvatar
                name={item.actor?.display_name ?? "Sun City"}
                avatarUrl={item.actor?.avatar_url}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#1D1D1F]">
                    {item.title}
                  </p>
                  <span className="shrink-0 text-[11px] text-[#86868B]">
                    {formatRelativeTimeTh(item.created_at)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73]">
                  {item.body}
                </p>
              </div>
              {!item.is_read && (
                <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-[#007AFF]" />
              )}
            </button>
          ))}
        </Card>
      )}
    </div>
  );
}
