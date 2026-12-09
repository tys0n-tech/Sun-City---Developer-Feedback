import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { useApp } from "@/context/app-context";
import { fetchDashboardData, type DashboardData } from "@/lib/api";
import { fetchWithSWR, getCached, invalidateCache } from "@/lib/cache";
import {
  Button,
  Card,
  CategoryPill,
  PriorityBadge,
  Skeleton,
  StatusBadge,
} from "@/components/ui";
import { formatRelativeTimeTh } from "@/lib/format";
import { IDEA_STATUS_META } from "@/lib/types";
import { LeaderboardSection } from "@/components/leaderboard-section";

export function DashboardPage() {
  const { user } = useApp();
  const cacheKey = user ? `dashboard:${user.id}` : "";
  const [data, setData] = useState<DashboardData | null>(() =>
    cacheKey ? getCached<DashboardData>(cacheKey) : null,
  );
  const [loading, setLoading] = useState(() =>
    cacheKey ? !getCached(cacheKey) : true,
  );
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(
    async (force = false) => {
      if (!user) return;
      const key = `dashboard:${user.id}`;
      if (force) {
        invalidateCache(key);
        setRefreshKey((k) => k + 1);
      }
      if (!getCached(key)) setLoading(true);
      setError(null);
      try {
        const fresh = await fetchWithSWR(
          key,
          () => fetchDashboardData(user),
          force ? 0 : 15_000,
        );
        setData(fresh);
      } catch (err) {
        setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
      } finally {
        setLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const statCards = data
    ? [
        {
          label: "Total Ideas",
          sub: "ข้อเสนอทั้งหมด",
          value: data.stats.totalIdeas,
          icon: Layers,
          accent: "text-[#1D1D1F] bg-[#F5F5F7]",
          href: "/ideas",
        },
        {
          label: "Pending Requests",
          sub: "รอตรวจสอบ",
          value: data.stats.pendingRequests,
          icon: Clock,
          accent: "text-[#5856D6] bg-[#5856D6]/10",
          href: "/ideas?status=submitted,under_review",
        },
        {
          label: "In Progress",
          sub: "กำลังดำเนินการ",
          value: data.stats.inProgress,
          icon: Sparkles,
          accent: "text-[#007AFF] bg-[#007AFF]/10",
          href: "/ideas?status=approved,in_progress",
        },
        {
          label: "Pending Re-check",
          sub: "รอแอดมินรีเช็ค",
          value: data.stats.pendingRecheck,
          icon: ClipboardCheck,
          accent: "text-[#8944AB] bg-[#AF52DE]/12",
          href: "/ideas?status=testing",
        },
        {
          label: "Rechecked",
          sub: "รีเช็คแล้ว",
          value: data.stats.completed,
          icon: CheckCircle2,
          accent: "text-[#34C759] bg-[#34C759]/12",
          href: "/ideas?status=completed",
        },
        {
          label: "Rejected",
          sub: "ไม่อนุมัติ",
          value: data.stats.rejected,
          icon: XCircle,
          accent: "text-[#FF3B30] bg-[#FF3B30]/10",
          href: "/ideas?status=rejected",
        },
        {
          label: "New Messages",
          sub: "ข้อความที่ยังไม่อ่าน",
          value: data.stats.newMessages,
          icon: MessageSquare,
          accent: "text-[#FF9500] bg-[#FF9500]/12",
          href: "/ideas?unread=1",
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#86868B]">
            {data?.workspaceName || "Sun City - Developer Feedback"}
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
            สวัสดี, {user?.display_name}
          </h1>
          <p className="mt-0.5 text-sm text-[#86868B]">
            ภาพรวมข้อเสนอ การอัปเดตสถานะ และบทสนทนาล่าสุดของทีม Admin และ Developer
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="secondary" onClick={() => void load(true)} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช
          </Button>
          <Link to="/ideas/create">
            <Button>
              <Plus className="h-4 w-4" /> สร้างข้อเสนอใหม่
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <Card className="border-[#FF3B30]/30 bg-[#FF3B30]/[0.05] p-4 text-sm text-[#D70015]">
          {error}
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-[118px] rounded-[18px]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {statCards.map((c) => {
            const Icon = c.icon;
            return (
              <Link key={c.label} to={c.href}>
                <Card interactive className="h-full p-4">
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-[12px] ${c.accent}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-[#C7C7CC]" />
                  </div>
                  <p className="mt-3 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[#1D1D1F]">
                    {c.value}
                  </p>
                  <p className="mt-1.5 text-xs font-semibold text-[#1D1D1F]">
                    {c.label}
                  </p>
                  <p className="text-[11px] text-[#86868B]">{c.sub}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {/* Individual Performance Leaderboard (DEV Performance + Admin Report Activity) */}
      <LeaderboardSection compact refreshKey={refreshKey} />

      {data && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <Card className="p-5 xl:col-span-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#1D1D1F]">
                ข้อเสนอล่าสุด
              </h2>
              <Link
                to="/ideas"
                className="text-xs font-medium text-[#007AFF] hover:underline"
              >
                ดูทั้งหมด →
              </Link>
            </div>
            <div className="divide-y divide-[#F2F2F7]">
              {data.recentIdeas.map((idea) => (
                <Link
                  key={idea.id}
                  to={`/ideas/${idea.id}`}
                  className="flex items-center justify-between gap-3 py-3 hover:bg-[#F5F5F7]/60 -mx-2 px-2 rounded-xl transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#86868B]">
                        {idea.idea_code}
                      </span>
                      <StatusBadge status={idea.status} />
                      <PriorityBadge priority={idea.priority} />
                      {idea.category && (
                        <CategoryPill
                          name={idea.category.name}
                          color={idea.category.color}
                        />
                      )}
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-[#1D1D1F]">
                      {idea.title}
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[#86868B]">
                    {formatRelativeTimeTh(idea.created_at)}
                  </span>
                </Link>
              ))}
            </div>
          </Card>

          <div className="space-y-6 xl:col-span-5">
            <Card className="p-5">
              <h2 className="mb-3 text-[15px] font-semibold text-[#1D1D1F]">
                บทสนทนาล่าสุด
              </h2>
              {data.latestConversations.length === 0 ? (
                <p className="text-xs text-[#86868B]">ยังไม่มีบทสนทนา</p>
              ) : (
                <div className="divide-y divide-[#F2F2F7]">
                  {data.latestConversations.map((c) => (
                    <Link
                      key={c.idea_id}
                      to={`/ideas/${c.idea_id}`}
                      className="flex items-start justify-between gap-2 py-2.5 hover:bg-[#F5F5F7]/60 -mx-2 px-2 rounded-xl"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#1D1D1F]">
                          {c.idea_code} · {c.idea_title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#6E6E73]">
                          {c.last_sender_name}: {c.last_message_preview}
                        </p>
                      </div>
                      {c.unread_count > 0 && (
                        <span className="shrink-0 rounded-full bg-[#FF3B30] px-2 py-0.5 text-[10px] font-semibold text-white">
                          {c.unread_count}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 text-[15px] font-semibold text-[#1D1D1F]">
                การเปลี่ยนสถานะล่าสุด
              </h2>
              <div className="space-y-2.5">
                {data.activityTimeline.slice(0, 6).map((h) => (
                  <Link
                    key={h.id}
                    to={`/ideas/${h.idea_id}`}
                    className="block rounded-xl border border-[#F2F2F7] p-2.5 hover:bg-[#F5F5F7]/60"
                  >
                    <p className="text-xs text-[#1D1D1F]">
                      <span className="font-semibold">{h.actor_name}</span> เปลี่ยน{" "}
                      <span className="font-mono font-semibold">{h.idea_code}</span>{" "}
                      เป็น{" "}
                      <span className="font-semibold text-[#007AFF]">
                        {IDEA_STATUS_META[h.to_status]?.thaiLabel}
                      </span>
                    </p>
                    {h.note && (
                      <p className="mt-0.5 truncate text-[11px] text-[#6E6E73]">
                        “{h.note}”
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
