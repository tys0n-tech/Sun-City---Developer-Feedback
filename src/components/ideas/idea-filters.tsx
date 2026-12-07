"use client";

import React from "react";
import { LayoutGrid, List, Search, X } from "lucide-react";
import { AppleSelect } from "@/components/ui/select";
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
          <AppleSelect
            ariaLabel="เรียงลำดับ"
            size="md"
            value={filters.sort}
            onChange={(val) =>
              onChange({
                ...filters,
                sort: val as IdeaFilterState["sort"],
              })
            }
            menuMinWidth={170}
            options={[
              { value: "latest", label: "ล่าสุดก่อน" },
              { value: "oldest", label: "เก่าสุดก่อน" },
              { value: "priority", label: "ความสำคัญสูงสุด" },
            ]}
          />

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
        <AppleSelect
          ariaLabel="กรองตามหมวดหมู่"
          size="sm"
          value={filters.categoryId}
          onChange={(val) => onChange({ ...filters, categoryId: val })}
          menuMinWidth={200}
          options={[
            { value: "", label: "ทุกหมวดหมู่" },
            ...categories.map((c) => ({
              value: c.id,
              label: c.name,
            })),
          ]}
        />

        <AppleSelect
          ariaLabel="กรองตามสถานะ"
          size="sm"
          value={filters.status}
          onChange={(val) => onChange({ ...filters, status: val })}
          menuMinWidth={240}
          options={[
            { value: "", label: "ทุกสถานะ" },
            {
              value: "submitted,under_review",
              label: "Pending Requests",
              description: "รอตรวจสอบทั้งหมด",
              dotColor: "#5856D6",
            },
            {
              value: "approved,in_progress",
              label: "In Progress",
              description: "กำลังดำเนินการทั้งหมด",
              dotColor: "#007AFF",
            },
            ...Object.entries(IDEA_STATUS_META).map(([slug, meta]) => ({
              value: slug,
              label: meta.label,
              description: meta.thaiLabel,
              dotColor: meta.dotColor,
            })),
          ]}
        />

        <AppleSelect
          ariaLabel="กรองตามระดับความสำคัญ"
          size="sm"
          value={filters.priority}
          onChange={(val) => onChange({ ...filters, priority: val })}
          menuMinWidth={200}
          options={[
            { value: "", label: "ทุกระดับความสำคัญ" },
            ...Object.entries(IDEA_PRIORITY_META).map(([slug, meta]) => ({
              value: slug,
              label: meta.label,
              description: meta.thaiLabel,
              dotColor: meta.dotColor,
            })),
          ]}
        />

        <AppleSelect
          ariaLabel="กรองตามผู้รับผิดชอบ"
          size="sm"
          value={filters.developerId}
          onChange={(val) => onChange({ ...filters, developerId: val })}
          menuMinWidth={220}
          options={[
            { value: "", label: "ผู้รับผิดชอบทั้งหมด" },
            ...developers.map((d) => ({
              value: d.id,
              label: d.display_name,
              description: `@${d.username}`,
            })),
          ]}
        />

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
