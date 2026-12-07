"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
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
import { useApp } from "@/components/providers/app-providers";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CategoryPill, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { formatRelativeTimeTh } from "@/lib/format";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { IdeaPriority, IdeaStatus } from "@/types/database";
import { IDEA_STATUS_META } from "@/types/domain";

interface DashboardPayload {
  workspaceName: string;
  stats: {
    totalIdeas: number;
    pendingRequests: number;
    inProgress: number;
    pendingRecheck: number;
    completed: number;
    rejected: number;
    newMessages: number;
  };
  recentIdeas: Array<{
    id: string;
    idea_code: string;
    title: string;
    priority: IdeaPriority;
    status: IdeaStatus;
    created_at: string;
    updated_at: string;
    message_count: number;
    unread_count: number;
    category?: { name: string; color: string };
  }>;
  recentlyUpdated: Array<{
    id: string;
    idea_code: string;
    title: string;
    priority: IdeaPriority;
    status: IdeaStatus;
    updated_at: string;
    category?: { name: string; color: string };
  }>;
  activityTimeline: Array<{
    id: string;
    idea_id: string;
    idea_code: string;
    idea_title: string;
    from_status: IdeaStatus | null;
    to_status: IdeaStatus;
    note: string | null;
    created_at: string;
    actor_name: string;
  }>;
  latestConversations: Array<{
    idea_id: string;
    idea_code: string;
    idea_title: string;
    status: IdeaStatus;
    unread_count: number;
    last_message_at: string;
    last_message_preview: string;
    last_sender_name: string;
  }>;
}

export default function DashboardPage() {
  const { user } = useApp();
  const cachedInitial = getClientCache<DashboardPayload>("dashboard");
  const [data, setData] = useState<DashboardPayload | null>(cachedInitial);
  const [loading, setLoading] = useState(!cachedInitial);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard");
      const json = (await res.json()) as {
        data?: DashboardPayload;
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message || "ไม่สามารถโหลดข้อมูล Dashboard ได้");
      }
      setClientCache("dashboard", json.data);
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(Boolean(cachedInitial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadDashboard]);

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
          value: data.stats.pendingRecheck ?? 0,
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
    <div className="space-y-7">
      {/* Welcome Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#86868B]">
            {data?.workspaceName || "Sun City - Developer Feedback"}
          </p>
          <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
            สวัสดี, {user?.display_name}
          </h1>
          <p className="mt-1 text-sm text-[#86868B]">
            ภาพรวมข้อเสนอ การอัปเดตสถานะ และบทสนทนาล่าสุดของทีม Admin และ Developer
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            onClick={() => void loadDashboard()}
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            รีเฟรช
          </Button>
          <Link href="/ideas/create">
            <Button size="md">
              <Plus className="h-4 w-4" />
              สร้างข้อเสนอใหม่
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <Card className="flex items-center justify-between gap-4 border-[#FF3B30]/30 bg-[#FF3B30]/[0.05] p-4">
          <div className="flex items-center gap-2.5 text-sm text-[#D70015]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void loadDashboard()}>
            ลองใหม่
          </Button>
        </Card>
      )}

      {/* 7 Statistics Cards */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {Array.from({ length: 7 }).map((_, idx) => (
            <Skeleton key={idx} className="h-[118px] w-full rounded-[18px]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link key={card.label} href={card.href}>
                <Card interactive className="p-4.5 h-full">
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-[12px] ${card.accent}`}
                    >
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-[#C7C7CC]" />
                  </div>
                  <p className="mt-3.5 text-[28px] font-semibold tracking-[-0.03em] text-[#1D1D1F] leading-none">
                    {card.value}
                  </p>
                  <p className="mt-1.5 text-xs font-semibold text-[#1D1D1F]">
                    {card.label}
                  </p>
                  <p className="text-[11px] text-[#86868B]">{card.sub}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {/* Main Content Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 rounded-[18px]" />
          <Skeleton className="h-72 rounded-[18px]" />
          <Skeleton className="h-72 rounded-[18px]" />
          <Skeleton className="h-72 rounded-[18px]" />
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Recent Ideas */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#F2F2F7] px-5 py-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                  Recent Ideas
                </h2>
                <p className="text-xs text-[#86868B]">ข้อเสนอที่เพิ่งส่งเข้ามาล่าสุด</p>
              </div>
              <Link
                href="/ideas"
                className="text-xs font-medium text-[#007AFF] hover:underline"
              >
                ดูทั้งหมด →
              </Link>
            </div>
            {data.recentIdeas.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="ยังไม่มีข้อเสนอ"
                  description="เริ่มต้นส่งไอเดียหรือแจ้งบั๊กแรกให้ทีม Developer"
                />
              </div>
            ) : (
              <div className="divide-y divide-[#F2F2F7]">
                {data.recentIdeas.map((idea) => (
                  <Link
                    key={idea.id}
                    href={`/ideas/${idea.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#F5F5F7]/65 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#86868B]">
                          {idea.idea_code}
                        </span>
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
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={idea.status} />
                      <span className="text-[11px] text-[#86868B]">
                        {formatRelativeTimeTh(idea.created_at)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Latest Conversations */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#F2F2F7] px-5 py-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                  Latest Conversations
                </h2>
                <p className="text-xs text-[#86868B]">ห้องสนทนาที่มีข้อความล่าสุด</p>
              </div>
            </div>
            {data.latestConversations.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="ยังไม่มีบทสนทนา"
                  description="เปิดข้อเสนอเพื่อเริ่มแชทแบบ Real-time กับทีม Developer"
                />
              </div>
            ) : (
              <div className="divide-y divide-[#F2F2F7]">
                {data.latestConversations.map((conv) => (
                  <Link
                    key={conv.idea_id}
                    href={`/ideas/${conv.idea_id}`}
                    className="flex items-start justify-between gap-3 px-5 py-3.5 hover:bg-[#F5F5F7]/65 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#86868B]">
                          {conv.idea_code}
                        </span>
                        <p className="truncate text-sm font-medium text-[#1D1D1F]">
                          {conv.idea_title}
                        </p>
                      </div>
                      <p className="mt-1 truncate text-xs text-[#6E6E73]">
                        <span className="font-medium text-[#1D1D1F]">
                          {conv.last_sender_name}:
                        </span>{" "}
                        {conv.last_message_preview}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      {conv.unread_count > 0 && (
                        <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#007AFF] px-1.5 py-0.5 text-[11px] font-semibold text-white">
                          {conv.unread_count}
                        </span>
                      )}
                      <span className="text-[11px] text-[#86868B]">
                        {formatRelativeTimeTh(conv.last_message_at)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Recently Updated */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#F2F2F7] px-5 py-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                  Recently Updated
                </h2>
                <p className="text-xs text-[#86868B]">รายการที่มีความคืบหน้าล่าสุด</p>
              </div>
            </div>
            {data.recentlyUpdated.length === 0 ? (
              <div className="p-6">
                <EmptyState title="ยังไม่มีการอัปเดต" />
              </div>
            ) : (
              <div className="divide-y divide-[#F2F2F7]">
                {data.recentlyUpdated.map((idea) => (
                  <Link
                    key={idea.id}
                    href={`/ideas/${idea.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#F5F5F7]/65 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#86868B]">
                          {idea.idea_code}
                        </span>
                        <PriorityBadge priority={idea.priority} />
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-[#1D1D1F]">
                        {idea.title}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={idea.status} />
                      <span className="text-[11px] text-[#86868B]">
                        {formatRelativeTimeTh(idea.updated_at)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>

          {/* Activity Timeline */}
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#F2F2F7] px-5 py-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                  Activity Timeline
                </h2>
                <p className="text-xs text-[#86868B]">ประวัติการเปลี่ยนสถานะงานล่าสุด</p>
              </div>
            </div>
            {data.activityTimeline.length === 0 ? (
              <div className="p-6">
                <EmptyState title="ยังไม่มีประวัติการเปลี่ยนสถานะ" />
              </div>
            ) : (
              <div className="divide-y divide-[#F2F2F7]">
                {data.activityTimeline.slice(0, 7).map((item) => (
                  <Link
                    key={item.id}
                    href={`/ideas/${item.idea_id}`}
                    className="flex items-start gap-3 px-5 py-3.5 hover:bg-[#F5F5F7]/65 transition-colors"
                  >
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          IDEA_STATUS_META[item.to_status]?.dotColor ?? "#007AFF",
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#1D1D1F] leading-relaxed">
                        <span className="font-semibold">{item.actor_name}</span>{" "}
                        เปลี่ยนสถานะ{" "}
                        <span className="font-mono font-semibold text-[#007AFF]">
                          {item.idea_code}
                        </span>{" "}
                        เป็น{" "}
                        <span className="font-semibold">
                          {IDEA_STATUS_META[item.to_status]?.label}
                        </span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-[#86868B]">
                        {item.note || item.idea_title}
                      </p>
                    </div>
                    <span className="shrink-0 text-[11px] text-[#86868B]">
                      {formatRelativeTimeTh(item.created_at)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
