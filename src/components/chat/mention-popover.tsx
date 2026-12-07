"use client";

import React from "react";
import { UserAvatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/badge";
import type { UserStub } from "@/types/domain";

export function MentionPopover({
  users,
  query,
  onSelect,
}: {
  users: UserStub[];
  query: string | null;
  onSelect: (username: string) => void;
}) {
  if (query === null) return null;

  const q = query.toLowerCase();
  const filtered = users
    .filter(
      (u) =>
        u.username.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q),
    )
    .slice(0, 6);

  if (filtered.length === 0) return null;

  return (
    <div className="absolute bottom-14 left-2 right-2 z-30 max-w-xs overflow-hidden rounded-[16px] border border-[#E5E5EA] bg-white shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
      <div className="border-b border-[#F2F2F7] px-3 py-1.5 text-[11px] font-semibold text-[#86868B]">
        กล่าวถึงสมาชิก (@mention)
      </div>
      <div className="max-h-52 overflow-y-auto py-1">
        {filtered.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => onSelect(u.username)}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-[#F5F5F7] transition-colors cursor-pointer"
          >
            <UserAvatar name={u.display_name} avatarUrl={u.avatar_url} size="xs" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-[#1D1D1F]">
                {u.display_name}
              </p>
              <p className="truncate text-[11px] text-[#86868B]">@{u.username}</p>
            </div>
            <RoleBadge role={u.role} />
          </button>
        ))}
      </div>
    </div>
  );
}
