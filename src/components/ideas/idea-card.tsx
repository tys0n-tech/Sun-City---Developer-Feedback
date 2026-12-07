"use client";

import React from "react";
import Link from "next/link";
import { MessageCircle, Paperclip } from "lucide-react";
import { Card } from "@/components/ui/card";
import { CategoryPill, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/ui/avatar";
import { formatAuthorName, formatRelativeTimeTh } from "@/lib/format";
import { prefetchIdea } from "@/lib/prefetch";
import type { IdeaSummary } from "@/types/domain";

export function IdeaCard({
  idea,
  onlineUserIds,
}: {
  idea: IdeaSummary;
  onlineUserIds?: Set<string>;
}) {
  return (
    <Link
      href={`/ideas/${idea.id}`}
      prefetch={true}
      onMouseEnter={() => prefetchIdea(idea.id)}
      className="block h-full"
    >
      <Card
        interactive
        className="flex h-full flex-col justify-between p-5"
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold text-[#86868B]">
              {idea.idea_code}
            </span>
            <StatusBadge status={idea.status} />
          </div>

          <h3 className="mt-2.5 line-clamp-2 text-[16px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
            {idea.title}
          </h3>
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#6E6E73]">
            {idea.description_text}
          </p>

          <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
            {idea.category && (
              <CategoryPill
                name={idea.category.name}
                color={idea.category.color}
              />
            )}
            <PriorityBadge priority={idea.priority} />
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-[#F2F2F7] pt-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <UserAvatar
              name={idea.author.display_name}
              avatarUrl={idea.author.avatar_url}
              size="xs"
              online={onlineUserIds?.has(idea.author.id)}
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#1D1D1F]">
                {formatAuthorName(idea.author)}
              </p>
              <p className="text-[11px] text-[#86868B]">
                {formatRelativeTimeTh(idea.created_at)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#86868B]">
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
          </div>
        </div>
      </Card>
    </Link>
  );
}
