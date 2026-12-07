import React from "react";
import { cn } from "@/lib/cn";
import type { IdeaPriority, IdeaStatus, RoleSlug } from "@/types/database";
import {
  IDEA_PRIORITY_META,
  IDEA_STATUS_META,
  ROLE_META,
} from "@/types/domain";

export function StatusBadge({
  status,
  showThai = false,
  className,
}: {
  status: IdeaStatus;
  showThai?: boolean;
  className?: string;
}) {
  const meta = IDEA_STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.bgClass,
        meta.textClass,
        className,
      )}
    >
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.dotColor }}
      />
      <span>{meta.label}</span>
      {showThai && <span className="opacity-75">· {meta.thaiLabel}</span>}
    </span>
  );
}

export function PriorityBadge({
  priority,
  className,
}: {
  priority: IdeaPriority;
  className?: string;
}) {
  const meta = IDEA_PRIORITY_META[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        meta.bgClass,
        meta.textClass,
        className,
      )}
    >
      <span
        className="h-1.5 w-1.5 rounded-full shrink-0"
        style={{ backgroundColor: meta.dotColor }}
      />
      {meta.label}
    </span>
  );
}

export function RoleBadge({
  role,
  className,
}: {
  role: RoleSlug;
  className?: string;
}) {
  const meta = ROLE_META[role];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        meta.bgClass,
        meta.textClass,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}

export function CategoryPill({
  name,
  color,
  className,
}: {
  name: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7]/80 px-2.5 py-0.5 text-xs font-medium text-[#1D1D1F] whitespace-nowrap",
        className,
      )}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: color }}
      />
      {name}
    </span>
  );
}
