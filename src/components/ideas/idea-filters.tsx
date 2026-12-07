"use client";

import React from "react";
import { LayoutGrid, List, Search, X } from "lucide-react";
import { IDEA_PRIORITY_META, IDEA_STATUS_META, type UserStub } from "@/types/domain";
import type { CategoryRow } from "@/types/database";

export interface IdeaFilterState {
  q: string;
  categoryId: string;
  status: string;
  priority: string;
  developerId: string;
  unread: boolean;
  sort: "latest" | "oldest" | "priority";
}

export function IdeaFilters({
  filters,
  onChange,
  viewMode,
  onViewModeChange,
  categories,
  developers,
}: {
  filters: IdeaFilterState;
  onChange: (next: IdeaFilterState) => void;
  viewMode: "card" | "list";
  onViewModeChange: (mode: "card" | "list") => void;
  categories: Pick<CategoryRow, "id" | "name">[];
  developers: UserStub[];
}) {
  const hasActiveFilter = Boolean(
    filters.q ||
      filters.categoryId ||
      filters.status ||
      filters.priority ||
      filters.developerId ||
      filters.unread,
  );

  return (
    <div className="apple-surface rounded-[18px] bg-white p-4 space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
          <input
            type="text"
            value={filters.q}
            onChange={(e) => onChange({ ...filters, q: e.target.value })}
            placeholder="ค้นหาตามหัวข้อหรือรายละเอียด..."
            className="apple-input h-10 w-full pl-10 pr-9 text-sm"
          />
          {filters.q && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, q: "" })}
              aria-label="ล้างคำค้นหา"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#86868B] hover:bg-[#F5F5F7] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="เรียงลำดับ"
            value={filters.sort}
            onChange={(e) =>
              onChange({
                ...filters,
                sort: e.target.value as IdeaFilterState["sort"],
              })
            }
            className="apple-input h-10 px-3 text-xs font-medium"
          >
            <option value="latest">ล่าสุดก่อน</option>
            <option value="oldest">เก่าสุดก่อน</option>
            <option value="priority">ความสำคัญสูงสุด</option>
          </select>

          <div className="flex rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-0.5">
            <button
              type="button"
              onClick={() => onViewModeChange("card")}
              title="Card View"
              className={`rounded-[9px] p-1.5 transition-all cursor-pointer ${
                viewMode === "card"
                  ? "bg-white text-[#1D1D1F] shadow-sm"
                  : "text-[#86868B] hover:text-[#1D1D1F]"
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("list")}
              title="List View"
              className={`rounded-[9px] p-1.5 transition-all cursor-pointer ${
                viewMode === "list"
                  ? "bg-white text-[#1D1D1F] shadow-sm"
                  : "text-[#86868B] hover:text-[#1D1D1F]"
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="กรองตามหมวดหมู่"
          value={filters.categoryId}
          onChange={(e) => onChange({ ...filters, categoryId: e.target.value })}
          className="apple-input h-9 px-3 text-xs"
        >
          <option value="">ทุกหมวดหมู่</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="กรองตามสถานะ"
          value={filters.status}
          onChange={(e) => onChange({ ...filters, status: e.target.value })}
          className="apple-input h-9 px-3 text-xs"
        >
          <option value="">ทุกสถานะ</option>
          <option value="submitted,under_review">
            Pending Requests · รอตรวจสอบทั้งหมด
          </option>
          <option value="approved,in_progress">
            In Progress · กำลังดำเนินการทั้งหมด
          </option>
          {Object.entries(IDEA_STATUS_META).map(([slug, meta]) => (
            <option key={slug} value={slug}>
              {meta.label} · {meta.thaiLabel}
            </option>
          ))}
        </select>

        <select
          aria-label="กรองตามระดับความสำคัญ"
          value={filters.priority}
          onChange={(e) => onChange({ ...filters, priority: e.target.value })}
          className="apple-input h-9 px-3 text-xs"
        >
          <option value="">ทุกระดับความสำคัญ</option>
          {Object.entries(IDEA_PRIORITY_META).map(([slug, meta]) => (
            <option key={slug} value={slug}>
              {meta.label} ({meta.thaiLabel})
            </option>
          ))}
        </select>

        <select
          aria-label="กรองตาม Developer"
          value={filters.developerId}
          onChange={(e) =>
            onChange({ ...filters, developerId: e.target.value })
          }
          className="apple-input h-9 px-3 text-xs"
        >
          <option value="">ผู้รับผิดชอบทั้งหมด</option>
          {developers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.display_name} (@{d.username})
            </option>
          ))}
        </select>

        {filters.unread && (
          <button
            type="button"
            onClick={() => onChange({ ...filters, unread: false })}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#FF9500]/30 bg-[#FF9500]/10 px-2.5 text-xs font-medium text-[#B25000] hover:bg-[#FF9500]/15 cursor-pointer"
          >
            <span>มีข้อความยังไม่อ่าน</span>
            <X className="h-3.5 w-3.5" />
          </button>
        )}

        {hasActiveFilter && (
          <button
            type="button"
            onClick={() =>
              onChange({
                q: "",
                categoryId: "",
                status: "",
                priority: "",
                developerId: "",
                unread: false,
                sort: filters.sort,
              })
            }
            className="inline-flex h-9 items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-[#007AFF] hover:bg-[#007AFF]/10 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" /> ล้างตัวกรอง
          </button>
        )}
      </div>
    </div>
  );
}
