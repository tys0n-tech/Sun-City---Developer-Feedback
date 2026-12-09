import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck } from "lucide-react";
import { useApp } from "@/context/app-context";
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api";
import { Button, Card, EmptyState, Skeleton } from "@/components/ui";
import { formatRelativeTimeTh } from "@/lib/format";
import type { NotificationRow } from "@/lib/types";

export function NotificationsPage() {
  const navigate = useNavigate();
  const { user, refreshUnread } = useApp();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      setItems(await fetchNotifications(user.id, filter));
    } finally {
      setLoading(false);
    }
  }, [user, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMarkAll = async () => {
    if (!user) return;
    await markAllNotificationsRead(user.id);
    await load();
    await refreshUnread();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
            การแจ้งเตือน
          </h1>
          <p className="text-sm text-[#86868B]">
            แจ้งเตือนรีพอร์ตใหม่ แชท มอบหมายงาน และการส่งกลับรีเช็ค
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void handleMarkAll()}>
          <CheckCheck className="h-4 w-4" /> อ่านทั้งหมดแล้ว
        </Button>
      </div>

      <div className="inline-flex rounded-[12px] border border-[#E5E5EA] bg-white p-1">
        {(["all", "unread"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-[9px] px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              filter === tab
                ? "bg-[#007AFF] text-white"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            }`}
          >
            {tab === "all" ? "ทั้งหมด" : "ยังไม่อ่าน"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-16 rounded-[16px]" />
          <Skeleton className="h-16 rounded-[16px]" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="ไม่มีการแจ้งเตือน"
        />
      ) : (
        <Card className="divide-y divide-[#F2F2F7] overflow-hidden">
          {items.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={async () => {
                if (!n.is_read) {
                  await markNotificationRead(n.id);
                  await refreshUnread();
                }
                if (n.idea_id) navigate(`/ideas/${n.idea_id}`);
                else await load();
              }}
              className={`flex w-full items-start justify-between gap-3 px-5 py-4 text-left hover:bg-[#F5F5F7]/70 cursor-pointer ${
                !n.is_read ? "bg-[#007AFF]/[0.04]" : ""
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1D1D1F]">{n.title}</p>
                <p className="mt-0.5 text-xs text-[#6E6E73]">{n.body}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-[11px] text-[#86868B]">
                  {formatRelativeTimeTh(n.created_at)}
                </span>
                {!n.is_read && (
                  <span className="h-2 w-2 rounded-full bg-[#007AFF]" />
                )}
              </div>
            </button>
          ))}
        </Card>
      )}
    </div>
  );
}
