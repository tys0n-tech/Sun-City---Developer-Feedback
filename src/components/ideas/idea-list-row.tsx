"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight, MessageCircle, Paperclip } from "lucide-react";
import { CategoryPill, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/ui/avatar";
import { formatAuthorName, formatRelativeTimeTh } from "@/lib/format";
import type { IdeaSummary } from "@/types/domain";

export function IdeaListRow({
  idea,
  onlineUserIds,
}: {
  idea: IdeaSummary;
  onlineUserIds?: Set<string>;
}) {
  return (
    <Link
      href={`/ideas/${idea.id}`}
      className="group flex flex-col gap-3 border-b border-[#F2F2F7] px-5 py-4 last:border-b-0 hover:bg-[#F5F5F7]/65 transition-colors sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-[#86868B]">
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
        <h3 className="mt-1.5 truncate text-[15px] font-semibold text-[#1D1D1F] group-hover:text-[#007AFF] transition-colors">
          {idea.title}
        </h3>
        <p className="mt-0.5 line-clamp-1 text-xs text-[#86868B]">
          {idea.description_text}
        </p>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
        <div className="flex items-center gap-2">
          <UserAvatar
            name={idea.author.display_name}
            avatarUrl={idea.author.avatar_url}
            size="xs"
            online={onlineUserIds?.has(idea.author.id)}
          />
          <div className="text-right">
            <p className="text-xs font-medium text-[#1D1D1F]">
              {formatAuthorName(idea.author)}
            </p>
            <p className="text-[11px] text-[#86868B]">
              {formatRelativeTimeTh(idea.created_at)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-xs text-[#86868B]">
          {idea.attachment_count > 0 && (
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-3.5 w-3.5" />
              {idea.attachment_count}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="h-3.5 w-3.5" />
            {idea.message_count}
          </span>
          <ChevronRight className="h-4 w-4 text-[#C7C7CC] group-hover:translate-x-0.5 group-hover:text-[#007AFF] transition-all" />
        </div>
      </div>
    </Link>
  );
}
