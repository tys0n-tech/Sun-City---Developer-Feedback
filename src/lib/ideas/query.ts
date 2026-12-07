import { escapePostgrestSearch } from "@/lib/search/escape";
import type { IdeaPriority, IdeaStatus, RoleSlug } from "@/types/database";
import { IDEA_PRIORITY_META } from "@/types/domain";

export type IdeaSortMode = "latest" | "oldest" | "priority";
export type IdeaScopeMode = "all" | "mine" | "assigned";

export interface IdeasFilterInput {
  q?: string | null;
  categoryId?: string | null;
  status?: IdeaStatus | string | null;
  priority?: IdeaPriority | string | null;
  developerId?: string | null;
  unread?: string | boolean | null;
  sort?: string | null;
  scope?: string | null;
  userRole: RoleSlug;
  userId: string;
  adminsCanViewAll: boolean;
}

export interface IdeasFilterSpec {
  escapedQuery: string;
  orSearchFilter: string | null;
  categoryId: string | null;
  status: string | null;
  statuses: string[];
  priority: string | null;
  developerId: string | null;
  unreadOnly: boolean;
  createdByFilter: string | null;
  sort: IdeaSortMode;
  scope: IdeaScopeMode;
}

export function buildIdeasFilterSpec(input: IdeasFilterInput): IdeasFilterSpec {
  const escapedQuery = input.q ? escapePostgrestSearch(input.q) : "";
  const orSearchFilter = escapedQuery
    ? `title.ilike.%${escapedQuery}%,description_text.ilike.%${escapedQuery}%`
    : null;

  const scope: IdeaScopeMode =
    input.scope === "mine" || input.scope === "assigned" ? input.scope : "all";
  const sort: IdeaSortMode =
    input.sort === "oldest" || input.sort === "priority" ? input.sort : "latest";

  let createdByFilter: string | null = null;
  if (scope === "mine") {
    createdByFilter = input.userId;
  } else if (input.userRole === "admin" && !input.adminsCanViewAll) {
    createdByFilter = input.userId;
  }

  let developerId = input.developerId?.trim() || null;
  if (scope === "assigned") {
    developerId = input.userId;
  }

  const rawStatus = input.status?.trim() || null;
  const statuses = rawStatus
    ? rawStatus
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const unreadOnly =
    input.unread === true || input.unread === "1" || input.unread === "true";

  return {
    escapedQuery,
    orSearchFilter,
    categoryId: input.categoryId?.trim() || null,
    status: rawStatus,
    statuses,
    priority: input.priority?.trim() || null,
    developerId,
    unreadOnly,
    createdByFilter,
    sort,
    scope,
  };
}

export function sortIdeasBySpec<
  T extends { priority: IdeaPriority; created_at: string },
>(items: T[], sort: IdeaSortMode): T[] {
  const copy = [...items];
  if (sort === "oldest") {
    copy.sort(
      (a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  } else if (sort === "priority") {
    copy.sort((a, b) => {
      const diff =
        (IDEA_PRIORITY_META[b.priority]?.weight ?? 0) -
        (IDEA_PRIORITY_META[a.priority]?.weight ?? 0);
      if (diff !== 0) return diff;
      return (
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    });
  } else {
    copy.sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }
  return copy;
}
