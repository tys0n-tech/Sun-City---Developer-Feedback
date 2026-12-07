import type { IdeaStatus } from "@/types/database";

export interface DashboardStats {
  totalIdeas: number;
  pendingRequests: number;
  inProgress: number;
  pendingRecheck: number;
  completed: number;
  rejected: number;
  newMessages: number;
}

export function computeDashboardStats(
  ideas: Array<{ id: string; status: IdeaStatus }>,
  messages: Array<{ idea_id: string; sender_id: string; created_at: string }>,
  readReceipts: Array<{ idea_id: string; last_read_at: string }>,
  currentUserId: string,
): DashboardStats {
  const receiptMap = new Map<string, number>();
  for (const r of readReceipts) {
    receiptMap.set(r.idea_id, new Date(r.last_read_at).getTime());
  }

  const accessibleIdeaIds = new Set(ideas.map((i) => i.id));
  let pendingRequests = 0;
  let inProgress = 0;
  let pendingRecheck = 0;
  let completed = 0;
  let rejected = 0;

  for (const idea of ideas) {
    if (idea.status === "submitted" || idea.status === "under_review") {
      pendingRequests += 1;
    } else if (idea.status === "approved" || idea.status === "in_progress") {
      inProgress += 1;
    } else if (idea.status === "testing") {
      pendingRecheck += 1;
    } else if (idea.status === "completed") {
      completed += 1;
    } else if (idea.status === "rejected") {
      rejected += 1;
    }
  }

  let newMessages = 0;
  for (const msg of messages) {
    if (!accessibleIdeaIds.has(msg.idea_id)) continue;
    if (msg.sender_id === currentUserId) continue;
    const lastRead = receiptMap.get(msg.idea_id) ?? 0;
    if (new Date(msg.created_at).getTime() > lastRead) {
      newMessages += 1;
    }
  }

  return {
    totalIdeas: ideas.length,
    pendingRequests,
    inProgress,
    pendingRecheck,
    completed,
    rejected,
    newMessages,
  };
}
