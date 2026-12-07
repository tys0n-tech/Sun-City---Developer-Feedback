"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, ChevronDown, ChevronUp, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppleSelect } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { UserAvatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/badge";
import { formatDateTimeTh } from "@/lib/format";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { UserStub } from "@/types/domain";

interface ActivityLogDTO {
  id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
  actor: UserStub | null;
}

const ACTION_OPTIONS = [
  "login",
  "logout",
  "create_idea",
  "edit_idea",
  "delete_idea",
  "send_message",
  "delete_message",
  "upload_attachment",
  "change_status",
  "assign_developer",
  "user_created",
  "user_updated",
  "user_role_changed",
  "user_suspended",
  "user_reactivated",
  "user_deleted",
  "password_reset",
  "password_changed",
  "category_updated",
  "settings_updated",
];

export default function AdminActivityLogsPage() {
  const initialCached = getClientCache<{
    logs: ActivityLogDTO[];
    pagination: { totalPages: number };
  }>("admin:logs:::1");
  const [logs, setLogs] = useState<ActivityLogDTO[]>(initialCached?.logs ?? []);
  const [loading, setLoading] = useState(!initialCached);
  const [actionFilter, setActionFilter] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(
    initialCached?.pagination.totalPages ?? 1,
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    const key = `admin:logs:${actionFilter}:${q}:${page}`;
    const hit = getClientCache<{
      logs: ActivityLogDTO[];
      pagination: { totalPages: number };
    }>(key);
    if (hit) {
      setLogs(hit.logs);
      setTotalPages(hit.pagination.totalPages);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const qs = new URLSearchParams();
      if (actionFilter) qs.set("action", actionFilter);
      if (q) qs.set("q", q);
      qs.set("page", String(page));
      qs.set("limit", "30");
      const res = await fetch(`/api/admin/activity-logs?${qs.toString()}`);
      const json = (await res.json()) as {
        data?: {
          logs: ActivityLogDTO[];
          pagination: { totalPages: number };
        };
      };
      if (json.data) {
        setClientCache(key, json.data);
        setLogs(json.data.logs);
        setTotalPages(json.data.pagination.totalPages);
      }
    } finally {
      setLoading(false);
    }
  }, [actionFilter, page, q]);

  const firstLoadRef = React.useRef(true);
  useEffect(() => {
    if (firstLoadRef.current) {
      firstLoadRef.current = false;
      void loadLogs();
      return;
    }
    const t = setTimeout(() => void loadLogs(), q ? 150 : 0);
    return () => clearTimeout(t);
  }, [loadLogs, q]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#86868B]">
          Super Admin
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
          ประวัติกิจกรรมทั้งหมด (Activity Logs)
        </h1>
        <p className="mt-1 text-sm text-[#86868B]">
          บันทึกตรวจสอบย้อนหลังสำหรับการเข้าสู่ระบบ การจัดการข้อเสนอ การแชท และความปลอดภัยทั้งหมด
        </p>
      </div>

      <Card className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="ค้นหาชื่อผู้ใช้งาน รหัสงาน หรือรายละเอียด..."
            className="apple-input h-10 w-full pl-10 pr-4 text-sm"
          />
        </div>
        <AppleSelect
          ariaLabel="กรองตามประเภทกิจกรรม"
          size="md"
          value={actionFilter}
          onChange={(val) => {
            setActionFilter(val);
            setPage(1);
          }}
          menuMinWidth={220}
          options={[
            { value: "", label: "ทุกประเภทกิจกรรม" },
            ...ACTION_OPTIONS.map((a) => ({
              value: a,
              label: a,
            })),
          ]}
        />
      </Card>

      {loading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-16 rounded-[16px]" />
          <Skeleton className="h-16 rounded-[16px]" />
          <Skeleton className="h-16 rounded-[16px]" />
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-6 w-6" />}
          title="ไม่พบประวัติกิจกรรม"
          description="ลองปรับคำค้นหาหรือประเภทกิจกรรม"
        />
      ) : (
        <Card className="overflow-hidden divide-y divide-[#F2F2F7]">
          {logs.map((log) => {
            const expanded = expandedId === log.id;
            return (
              <div key={log.id} className="bg-white">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : log.id)}
                  className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left hover:bg-[#F5F5F7]/60 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <UserAvatar
                      name={log.actor?.display_name ?? "System"}
                      avatarUrl={log.actor?.avatar_url}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#1D1D1F]">
                          {log.actor?.display_name ?? "System"}
                        </span>
                        {log.actor && <RoleBadge role={log.actor.role} />}
                        <span className="rounded-md bg-[#007AFF]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#007AFF]">
                          {log.action}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#86868B]">
                        {formatDateTimeTh(log.created_at)}
                        {log.ip_address ? ` · IP ${log.ip_address}` : ""}
                      </p>
                    </div>
                  </div>
                  {expanded ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-[#86868B]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-[#86868B]" />
                  )}
                </button>

                {expanded && (
                  <div className="border-t border-[#F2F2F7] bg-[#F5F5F7]/70 px-5 py-3.5">
                    <pre className="overflow-x-auto text-xs font-mono text-[#1D1D1F]">
                      {JSON.stringify(
                        {
                          target_type: log.target_type,
                          target_id: log.target_id,
                          metadata: log.metadata,
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            ก่อนหน้า
          </Button>
          <span className="text-xs text-[#86868B]">
            หน้า {page} / {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            ถัดไป
          </Button>
        </div>
      )}
    </div>
  );
}
