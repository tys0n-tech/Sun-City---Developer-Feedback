"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, Plus } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { IdeaCard } from "@/components/ideas/idea-card";
import { IdeaListRow } from "@/components/ideas/idea-list-row";
import {
  IdeaFilters,
  type IdeaFilterState,
} from "@/components/ideas/idea-filters";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { CategoryRow } from "@/types/database";
import type { IdeaSummary, UserStub } from "@/types/domain";

function IdeasExplorerContent() {
  const searchParams = useSearchParams();
  const { onlineUserIds } = useApp();

  const [filters, setFilters] = useState<IdeaFilterState>({
    q: searchParams.get("q") || "",
    categoryId: searchParams.get("categoryId") || "",
    status: searchParams.get("status") || "",
    priority: searchParams.get("priority") || "",
    developerId: searchParams.get("developerId") || "",
    unread:
      searchParams.get("unread") === "1" ||
      searchParams.get("unread") === "true",
    sort: "latest",
  });
  const [viewMode, setViewMode] = useState<"card" | "list">("card");
  const [page, setPage] = useState(1);
  const initialKey = `ideas:${filters.q}:${filters.categoryId}:${filters.status}:${filters.priority}:${filters.developerId}:${filters.unread ? "1" : ""}:${filters.sort}:1`;
  const cachedIdeas = getClientCache<{
    ideas: IdeaSummary[];
    pagination: { page: number; total: number; totalPages: number };
  }>(initialKey);
  const [ideas, setIdeas] = useState<IdeaSummary[]>(cachedIdeas?.ideas ?? []);
  const [pagination, setPagination] = useState(
    cachedIdeas?.pagination ?? {
      page: 1,
      total: 0,
      totalPages: 1,
    },
  );
  const [categories, setCategories] = useState<Pick<CategoryRow, "id" | "name">[]>(
    () => getClientCache<Pick<CategoryRow, "id" | "name">[]>("categories") ?? [],
  );
  const [developers, setDevelopers] = useState<UserStub[]>(
    () => getClientCache<UserStub[]>("directory:all") ?? [],
  );
  const [loading, setLoading] = useState(!cachedIdeas);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cachedCats = getClientCache<Pick<CategoryRow, "id" | "name">[]>("categories");
    const cachedDevs = getClientCache<UserStub[]>("directory:all");
    if (cachedCats && cachedDevs) return;

    void Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/users/directory").then((r) => r.json()),
    ]).then(([catJson, devJson]) => {
      if (catJson.data?.categories) {
        setCategories(catJson.data.categories);
        setClientCache("categories", catJson.data.categories);
      }
      if (devJson.data?.users) {
        setDevelopers(devJson.data.users);
        setClientCache("directory:all", devJson.data.users);
      }
    });
  }, []);

  const loadIdeas = useCallback(async () => {
    const cacheKey = `ideas:${filters.q}:${filters.categoryId}:${filters.status}:${filters.priority}:${filters.developerId}:${filters.unread ? "1" : ""}:${filters.sort}:${page}`;
    const hit = getClientCache<{
      ideas: IdeaSummary[];
      pagination: { page: number; total: number; totalPages: number };
    }>(cacheKey);
    if (hit) {
      setIdeas(hit.ideas);
      setPagination(hit.pagination);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (filters.q) qs.set("q", filters.q);
      if (filters.categoryId) qs.set("categoryId", filters.categoryId);
      if (filters.status) qs.set("status", filters.status);
      if (filters.priority) qs.set("priority", filters.priority);
      if (filters.developerId) qs.set("developerId", filters.developerId);
      if (filters.unread) qs.set("unread", "1");
      qs.set("sort", filters.sort);
      qs.set("page", String(page));
      qs.set("limit", "18");

      const res = await fetch(`/api/ideas?${qs.toString()}`);
      const json = (await res.json()) as {
        data?: {
          ideas: IdeaSummary[];
          pagination: { page: number; total: number; totalPages: number };
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message || "ไม่สามารถโหลดรายการข้อเสนอได้");
      }
      setClientCache(cacheKey, json.data);
      setIdeas(json.data.ideas);
      setPagination(json.data.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  const isFirstLoadRef = React.useRef(true);
  useEffect(() => {
    if (isFirstLoadRef.current) {
      isFirstLoadRef.current = false;
      void loadIdeas();
      return;
    }
    const t = setTimeout(() => {
      void loadIdeas();
    }, filters.q ? 180 : 0);
    return () => clearTimeout(t);
  }, [filters.q, loadIdeas]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
            ข้อเสนอทั้งหมด
          </h1>
          <p className="mt-1 text-sm text-[#86868B]">
            ค้นหา กรอง และติดตามข้อเสนอแนะและรายงานบั๊กทั้งหมด ({pagination.total} รายการ)
          </p>
        </div>
        <Link href="/ideas/create">
          <Button>
            <Plus className="h-4 w-4" /> สร้างข้อเสนอใหม่
          </Button>
        </Link>
      </div>

      <IdeaFilters
        filters={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        categories={categories}
        developers={developers}
      />

      {error && (
        <Card className="flex items-center justify-between gap-4 border-[#FF3B30]/30 bg-[#FF3B30]/[0.05] p-4">
          <div className="flex items-center gap-2 text-sm text-[#D70015]">
            <AlertCircle className="h-4 w-4" />
            <span>{error}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void loadIdeas()}>
            ลองใหม่
          </Button>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52 rounded-[18px]" />
          ))}
        </div>
      ) : ideas.length === 0 ? (
        <EmptyState
          title="ไม่พบข้อเสนอที่ตรงกับเงื่อนไข"
          description="ลองปรับคำค้นหาหรือตัวกรอง หรือสร้างข้อเสนอใหม่ได้เลย"
          action={
            <Link href="/ideas/create">
              <Button>
                <Plus className="h-4 w-4" /> สร้างข้อเสนอใหม่
              </Button>
            </Link>
          }
        />
      ) : viewMode === "card" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ideas.map((idea) => (
            <IdeaCard
              key={idea.id}
              idea={idea}
              onlineUserIds={onlineUserIds}
            />
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          {ideas.map((idea) => (
            <IdeaListRow
              key={idea.id}
              idea={idea}
              onlineUserIds={onlineUserIds}
            />
          ))}
        </Card>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            ก่อนหน้า
          </Button>
          <span className="text-xs font-medium text-[#86868B]">
            หน้า {pagination.page} / {pagination.totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            ถัดไป
          </Button>
        </div>
      )}
    </div>
  );
}

export default function IdeasPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-28 w-full" />
        </div>
      }
    >
      <IdeasExplorerContent />
    </Suspense>
  );
}
