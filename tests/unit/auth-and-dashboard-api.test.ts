import { describe, expect, it } from "vitest";
import { computeDashboardStats } from "@/lib/dashboard/stats";
import { changePasswordSchema, loginSchema } from "@/lib/validation/schemas";

describe("Task 6: Dashboard aggregation and auth/profile schemas", () => {
  it("computes exact KPI counters across all 8 statuses and unread message counts", () => {
    const stats = computeDashboardStats(
      [
        { id: "1", status: "submitted" },
        { id: "2", status: "under_review" },
        { id: "3", status: "approved" },
        { id: "4", status: "in_progress" },
        { id: "5", status: "testing" },
        { id: "6", status: "completed" },
        { id: "7", status: "rejected" },
        { id: "8", status: "on_hold" },
      ],
      [
        { idea_id: "1", sender_id: "other", created_at: "2026-12-07T10:00:00Z" },
        { idea_id: "1", sender_id: "me", created_at: "2026-12-07T10:05:00Z" },
        { idea_id: "2", sender_id: "other", created_at: "2026-12-07T09:00:00Z" },
        { idea_id: "2", sender_id: "other", created_at: "2026-12-07T11:00:00Z" },
      ],
      [{ idea_id: "2", last_read_at: "2026-12-07T10:00:00Z" }],
      "me",
    );

    expect(stats).toEqual({
      totalIdeas: 8,
      pendingRequests: 2, // submitted + under_review
      inProgress: 2, // approved + in_progress
      pendingRecheck: 1, // testing
      completed: 1,
      rejected: 1,
      newMessages: 2, // idea 1 (1 unread from other) + idea 2 (1 unread after last_read_at)
    });
  });

  it("validates login and password change constraints", () => {
    expect(loginSchema.safeParse({ email: "bad", password: "123" }).success).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword123!",
        newPassword: "OldPassword123!",
      }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "OldPassword123!",
        newPassword: "NewStrongPassword!2026",
      }).success,
    ).toBe(true);
  });
});
