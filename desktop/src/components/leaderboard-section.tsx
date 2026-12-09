import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  CheckCircle2,
  ClipboardList,
  Code2,
  Crown,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import {
  computeLeaderboard,
  fetchLeaderboardRawData,
  type LeaderboardRawData,
  type LeaderboardTimeframe,
} from "@/lib/leaderboard";
import { Card, RoleBadge, Skeleton, UserAvatar } from "@/components/ui";
import { cn } from "@/lib/cn";
import { fetchWithSWR, getCached, invalidateCache } from "@/lib/cache";

const TIMEFRAME_OPTIONS: Array<{ value: LeaderboardTimeframe; label: string }> = [
  { value: "today", label: "วันนี้" },
  { value: "week", label: "สัปดาห์นี้" },
  { value: "month", label: "เดือนนี้" },
  { value: "all", label: "ทั้งหมด" },
];

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FEF3C7] text-xs font-bold text-[#B45309] ring-1 ring-[#F59E0B]/30">
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-xs font-bold text-[#475569] ring-1 ring-[#94A3B8]/30">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FFEDD5] text-xs font-bold text-[#C2410C] ring-1 ring-[#FB923C]/30">
        3
      </span>
    );
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F4F4F5] text-xs font-semibold text-[#71717A]">
      {rank}
    </span>
  );
}

export function LeaderboardSection({
  compact = false,
  refreshKey = 0,
}: {
  compact?: boolean;
  refreshKey?: number;
}) {
  const [raw, setRaw] = useState<LeaderboardRawData | null>(() =>
    getCached<LeaderboardRawData>("leaderboard"),
  );
  const [loading, setLoading] = useState(() => !getCached("leaderboard"));
  const [error, setError] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<LeaderboardTimeframe>("all");

  const load = useCallback(async (force = false) => {
    if (force) invalidateCache("leaderboard");
    if (!getCached("leaderboard")) setLoading(true);
    setError(null);
    try {
      const data = await fetchWithSWR(
        "leaderboard",
        fetchLeaderboardRawData,
        force ? 0 : 20_000,
      );
      setRaw(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "โหลดสถิติผลงานไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(refreshKey > 0);
  }, [load, refreshKey]);

  const snapshot = useMemo(() => {
    if (!raw) return null;
    return computeLeaderboard(raw, timeframe);
  }, [raw, timeframe]);

  const activeTimeframeLabel =
    TIMEFRAME_OPTIONS.find((t) => t.value === timeframe)?.label ?? "ทั้งหมด";

  const maxDevCount = Math.max(
    1,
    snapshot?.devLeaderboard[0]?.resolvedCount ?? 0,
  );
  const maxAdminCount = Math.max(
    1,
    snapshot?.adminLeaderboard[0]?.totalCases ?? 0,
  );

  return (
    <section className="space-y-4">
      {/* Header + Segmented Timeframe Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#18181B] text-white">
            <Trophy className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#18181B]">
                สถิติผลงานรายบุคคล
              </h2>
              {compact && (
                <Link
                  to="/leaderboard"
                  className="text-xs font-medium text-[#007AFF] hover:underline"
                >
                  เปิดหน้าเต็ม →
                </Link>
              )}
            </div>
            <p className="text-xs text-[#71717A]">
              อันดับผลงาน DEV Performance และ Admin Report Activity ({activeTimeframeLabel})
            </p>
          </div>
        </div>

        {/* Timeframe Segmented Control */}
        <div className="inline-flex items-center rounded-[10px] border border-black/[0.06] bg-[#F4F4F5] p-1">
          {TIMEFRAME_OPTIONS.map((opt) => {
            const active = timeframe === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTimeframe(opt.value)}
                className={cn(
                  "rounded-[7px] px-3 py-1 text-xs font-medium transition-all cursor-pointer",
                  active
                    ? "bg-white text-[#18181B] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[#71717A] hover:text-[#18181B]",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <Card className="border-[#FF3B30]/30 bg-[#FF3B30]/[0.05] p-4 text-xs text-[#D70015]">
          {error}
        </Card>
      )}

      {loading || !snapshot ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[92px] rounded-[14px]" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-[260px] rounded-[16px]" />
            <Skeleton className="h-[260px] rounded-[16px]" />
          </div>
        </div>
      ) : (
        <>
          {/* Top Summary Totals */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#71717A]">
                  DEV แก้ไขเสร็จสิ้น
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#34C759]/12 text-[#16A34A]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2 text-[24px] font-semibold leading-none tracking-[-0.03em] text-[#18181B]">
                {snapshot.summary.totalDevResolved}
                <span className="ml-1 text-xs font-medium text-[#71717A]">งาน</span>
              </p>
              <p className="mt-1.5 text-[11px] text-[#71717A]">
                ปิดรีพอร์ตแล้ว {snapshot.summary.totalDevCompleted} เคส
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#71717A]">
                  Admin รีพอร์ต / จัดการ
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#007AFF]/12 text-[#007AFF]">
                  <ClipboardList className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2 text-[24px] font-semibold leading-none tracking-[-0.03em] text-[#18181B]">
                {snapshot.summary.totalAdminCases}
                <span className="ml-1 text-xs font-medium text-[#71717A]">เคส</span>
              </p>
              <p className="mt-1.5 text-[11px] text-[#71717A]">
                แจ้งใหม่ {snapshot.summary.totalAdminReported} · รีเช็ค/จัดการ{" "}
                {snapshot.summary.totalAdminHandled}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#71717A]">
                  Top Developer
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#FEF3C7] text-[#B45309]">
                  <Crown className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2 truncate text-[16px] font-semibold tracking-[-0.02em] text-[#18181B]">
                {snapshot.summary.topDev
                  ? snapshot.summary.topDev.user.display_name
                  : "ยังไม่มีข้อมูล"}
              </p>
              <p className="mt-1 text-[11px] text-[#71717A]">
                {snapshot.summary.topDev
                  ? `แก้ไขเสร็จ ${snapshot.summary.topDev.resolvedCount} งาน (${activeTimeframeLabel})`
                  : `ยังไม่มีงานที่แก้เสร็จ (${activeTimeframeLabel})`}
              </p>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#71717A]">
                  Top Admin
                </span>
                <span className="flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#EDE9FE] text-[#7C3AED]">
                  <Award className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className="mt-2 truncate text-[16px] font-semibold tracking-[-0.02em] text-[#18181B]">
                {snapshot.summary.topAdmin
                  ? snapshot.summary.topAdmin.user.display_name
                  : "ยังไม่มีข้อมูล"}
              </p>
              <p className="mt-1 text-[11px] text-[#71717A]">
                {snapshot.summary.topAdmin
                  ? `รีพอร์ต/จัดการ ${snapshot.summary.topAdmin.totalCases} เคส (${activeTimeframeLabel})`
                  : `ยังไม่มีกิจกรรม (${activeTimeframeLabel})`}
              </p>
            </Card>
          </div>

          {/* 2-Column Split Leaderboard */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Left: DEV Performance */}
            <Card className="min-w-0 overflow-hidden p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#34C759]/12 text-[#16A34A]">
                    <Code2 className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-[14.5px] font-semibold text-[#18181B]">
                      DEV Performance
                    </h3>
                    <p className="text-[11px] text-[#71717A]">
                      จำนวนงานที่แก้ไขเสร็จสิ้นแล้ว (Fixed / Resolved)
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#F4F4F5] px-2.5 py-1 text-[11px] font-semibold text-[#52525B]">
                  {snapshot.devLeaderboard.length} คน
                </span>
              </div>

              {snapshot.devLeaderboard.length === 0 ? (
                <div className="rounded-xl bg-[#FAFAFB] py-10 text-center text-xs text-[#71717A]">
                  ยังไม่มีรายชื่อ Developer ในระบบ
                </div>
              ) : (
                <div className="space-y-3">
                  {snapshot.devLeaderboard.map((row, idx) => {
                    const pct =
                      row.resolvedCount > 0
                        ? Math.max(8, Math.round((row.resolvedCount / maxDevCount) * 100))
                        : 0;
                    return (
                      <div
                        key={row.user.id}
                        className="rounded-[12px] border border-black/[0.05] bg-[#FAFAFB] p-3 transition-colors hover:bg-[#F4F4F5]/80"
                      >
                        <div className="flex items-center gap-3">
                          <RankBadge rank={idx + 1} />
                          <UserAvatar
                            name={row.user.display_name}
                            avatarUrl={row.user.avatar_url}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-[13px] font-semibold text-[#18181B]">
                                {row.user.display_name}
                              </p>
                              <span className="truncate text-[11px] text-[#A1A1AA]">
                                @{row.user.username}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#71717A]">
                              <span>ปิดรีพอร์ตแล้ว {row.completedCount}</span>
                              <span>·</span>
                              <span>กำลังทำ {row.inProgressCount}</span>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-[18px] font-bold leading-none tracking-[-0.02em] text-[#18181B]">
                              {row.resolvedCount}
                            </p>
                            <p className="mt-0.5 text-[10px] font-medium text-[#71717A]">
                              Fixed
                            </p>
                          </div>
                        </div>

                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06]">
                          <div
                            className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Right: Admin Report Activity */}
            <Card className="min-w-0 overflow-hidden p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#007AFF]/12 text-[#007AFF]">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-[14.5px] font-semibold text-[#18181B]">
                      Admin Report Activity
                    </h3>
                    <p className="text-[11px] text-[#71717A]">
                      จำนวนเคสที่รีพอร์ตหรือจัดการไปแล้วของแต่ละคน
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#F4F4F5] px-2.5 py-1 text-[11px] font-semibold text-[#52525B]">
                  {snapshot.adminLeaderboard.length} คน
                </span>
              </div>

              {snapshot.adminLeaderboard.length === 0 ? (
                <div className="rounded-xl bg-[#FAFAFB] py-10 text-center text-xs text-[#71717A]">
                  ยังไม่มีรายชื่อ Admin ในระบบ
                </div>
              ) : (
                <div className="space-y-3">
                  {snapshot.adminLeaderboard.map((row, idx) => {
                    const pct =
                      row.totalCases > 0
                        ? Math.max(8, Math.round((row.totalCases / maxAdminCount) * 100))
                        : 0;
                    return (
                      <div
                        key={row.user.id}
                        className="rounded-[12px] border border-black/[0.05] bg-[#FAFAFB] p-3 transition-colors hover:bg-[#F4F4F5]/80"
                      >
                        <div className="flex items-center gap-3">
                          <RankBadge rank={idx + 1} />
                          <UserAvatar
                            name={row.user.display_name}
                            avatarUrl={row.user.avatar_url}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-[13px] font-semibold text-[#18181B]">
                                {row.user.display_name}
                              </p>
                              <RoleBadge role={row.user.role} />
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#71717A]">
                              <span>รีพอร์ต {row.reportedCount} เคส</span>
                              <span>·</span>
                              <span>รีเช็ค/จัดการ {row.handledCount} เคส</span>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-[18px] font-bold leading-none tracking-[-0.02em] text-[#18181B]">
                              {row.totalCases}
                            </p>
                            <p className="mt-0.5 text-[10px] font-medium text-[#71717A]">
                              เคส
                            </p>
                          </div>
                        </div>

                        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06]">
                          <div
                            className="h-full rounded-full bg-[#007AFF] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </section>
  );
}
