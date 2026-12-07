"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LayoutGrid, List, Plus } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { IdeaCard } from "@/components/ideas/idea-card";
import { IdeaListRow } from "@/components/ideas/idea-list-row";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { IdeaSummary } from "@/types/domain";

export default function MyIdeasPage() {
  const { user, onlineUserIds } = useApp();
  const isDevOrSuper =
    user?.role === "developer" || user?.role === "super_admin";

  const [scope, setScope] = useState<"mine" | "assigned">("mine");
  const [viewMode, setViewMode] = useState<"card" | "list">("list");
  const [ideas, setIdeas] = useState<IdeaSummary[]>(
    () => getClientCache<IdeaSummary[]>("my-ideas:mine") ?? [],
  );
  const [loading, setLoading] = useState(
    () => !getClientCache<IdeaSummary[]>("my-ideas:mine"),
  );

  const load = useCallback(async () => {
    const key = `my-ideas:${scope}`;
    const hit = getClientCache<IdeaSummary[]>(key);
    if (hit) {
      setIdeas(hit);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch(`/api/ideas?scope=${scope}&limit=50`);
      const json = (await res.json()) as { data?: { ideas: IdeaSummary[] } };
      if (json.data?.ideas) {
        setClientCache(key, json.data.ideas);
        setIdeas(json.data.ideas);
      }
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
            ข้อเสนอของฉัน
          </h1>
          <p className="mt-1 text-sm text-[#86868B]">
            ติดตามสถานะและบทสนทนาของข้อเสนอที่เกี่ยวข้องกับคุณ
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex rounded-[12px] border border-[#E5E5EA] bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("card")}
              className={`rounded-[9px] p-1.5 cursor-pointer ${
                viewMode === "card"
                  ? "bg-[#F5F5F7] text-[#1D1D1F]"
                  : "text-[#86868B]"
              }`}
              title="Card View"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`rounded-[9px] p-1.5 cursor-pointer ${
                viewMode === "list"
                  ? "bg-[#F5F5F7] text-[#1D1D1F]"
                  : "text-[#86868B]"
              }`}
              title="List View"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
          <Link href="/ideas/create">
            <Button>
              <Plus className="h-4 w-4" /> สร้างข้อเสนอใหม่
            </Button>
          </Link>
        </div>
      </div>

      {isDevOrSuper && (
        <div className="inline-flex rounded-[14px] border border-[#E5E5EA] bg-white p-1">
          <button
            type="button"
            onClick={() => setScope("mine")}
            className={`rounded-[10px] px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              scope === "mine"
                ? "bg-[#007AFF] text-white"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            }`}
          >
            ที่ฉันสร้าง
          </button>
          <button
            type="button"
            onClick={() => setScope("assigned")}
            className={`rounded-[10px] px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              scope === "assigned"
                ? "bg-[#007AFF] text-white"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            }`}
          >
            ที่ได้รับมอบหมายให้ดูแล
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-[18px]" />
          <Skeleton className="h-24 rounded-[18px]" />
          <Skeleton className="h-24 rounded-[18px]" />
        </div>
      ) : ideas.length === 0 ? (
        <EmptyState
          title={
            scope === "assigned"
              ? "ยังไม่มีงานที่ได้รับมอบหมาย"
              : "คุณยังไม่ได้สร้างข้อเสนอ"
          }
          description="ข้อเสนอที่คุณสร้างหรือดูแลจะแสดงอยู่ที่นี่เพื่อให้ติดตามได้ง่าย"
          action={
            <Link href="/ideas/create">
              <Button>
                <Plus className="h-4 w-4" /> สร้างข้อเสนอแรก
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
    </div>
  );
}
