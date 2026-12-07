import { describe, expect, it } from "vitest";
import { buildIdeasFilterSpec, sortIdeasBySpec } from "@/lib/ideas/query";
import { evaluateStatusTransition } from "@/lib/security/rbac";
import { buildNotificationPayloads } from "@/lib/notifications/dispatcher";

describe("Task 7: Ideas query filtering, PostgREST escaping, and sorting", () => {
  it("Review Focus #5: builds escaped search filters and enforces own-only scope for restricted admins", () => {
    const spec = buildIdeasFilterSpec({
      q: "บั๊ก, (50%)_รถ*",
      categoryId: "cat-1",
      status: "in_progress",
      priority: "high",
      developerId: "dev-1",
      sort: "priority",
      scope: "all",
      userRole: "admin",
      userId: "admin-1",
      adminsCanViewAll: false,
    });

    expect(spec.escapedQuery).toBe("บั๊ก 50\\%\\_รถ");
    expect(spec.orSearchFilter).toBe(
      "title.ilike.%บั๊ก 50\\%\\_รถ%,description_text.ilike.%บั๊ก 50\\%\\_รถ%",
    );
    expect(spec.createdByFilter).toBe("admin-1");
  });

  it("allows admins to view all ideas when adminsCanViewAll is true unless scope is mine", () => {
    const allSpec = buildIdeasFilterSpec({
      userRole: "admin",
      userId: "admin-1",
      adminsCanViewAll: true,
      scope: "all",
    });
    expect(allSpec.createdByFilter).toBeNull();

    const mineSpec = buildIdeasFilterSpec({
      userRole: "admin",
      userId: "admin-1",
      adminsCanViewAll: true,
      scope: "mine",
    });
    expect(mineSpec.createdByFilter).toBe("admin-1");
  });

  it("sorts ideas by priority weight (critical > high > normal > low), then latest", () => {
    const sorted = sortIdeasBySpec(
      [
        { id: "a", priority: "normal", created_at: "2026-12-07T12:00:00Z" },
        { id: "b", priority: "critical", created_at: "2026-12-07T08:00:00Z" },
        { id: "c", priority: "high", created_at: "2026-12-07T10:00:00Z" },
        { id: "d", priority: "critical", created_at: "2026-12-07T14:00:00Z" },
      ],
      "priority",
    );
    expect(sorted.map((x) => x.id)).toEqual(["d", "b", "c", "a"]);
  });

  it("enforces Dev -> Admin re-check -> creator close workflow rules", () => {
    // Dev cannot directly close an Admin's report
    const devCloseOther = evaluateStatusTransition({
      role: "developer",
      userId: "dev-1",
      ideaCreatedBy: "admin-1",
      fromStatus: "in_progress",
      toStatus: "completed",
    });
    expect(devCloseOther.allowed).toBe(false);
    expect(devCloseOther.code).toBe("RECHECK_REQUIRED");

    // Dev can send back for Admin re-check ("testing")
    const devSendRecheck = evaluateStatusTransition({
      role: "developer",
      userId: "dev-1",
      ideaCreatedBy: "admin-1",
      fromStatus: "in_progress",
      toStatus: "testing",
    });
    expect(devSendRecheck.allowed).toBe(true);

    // Report creator (Admin) can close when status is "testing"
    const creatorClose = evaluateStatusTransition({
      role: "admin",
      userId: "admin-1",
      ideaCreatedBy: "admin-1",
      fromStatus: "testing",
      toStatus: "completed",
    });
    expect(creatorClose.allowed).toBe(true);

    // Report creator sending back to Dev requires a reason
    const creatorReopenNoNote = evaluateStatusTransition({
      role: "admin",
      userId: "admin-1",
      ideaCreatedBy: "admin-1",
      fromStatus: "testing",
      toStatus: "in_progress",
      note: "",
    });
    expect(creatorReopenNoNote.allowed).toBe(false);
    expect(creatorReopenNoNote.code).toBe("RECHECK_NOTE_REQUIRED");

    const creatorReopenWithNote = evaluateStatusTransition({
      role: "admin",
      userId: "admin-1",
      ideaCreatedBy: "admin-1",
      fromStatus: "testing",
      toStatus: "in_progress",
      note: "ยังมีบั๊กตอนเปิดเมนูการาจ",
    });
    expect(creatorReopenWithNote.allowed).toBe(true);

    // Different Admin cannot close someone else's report
    const otherAdminClose = evaluateStatusTransition({
      role: "admin",
      userId: "admin-2",
      ideaCreatedBy: "admin-1",
      fromStatus: "testing",
      toStatus: "completed",
    });
    expect(otherAdminClose.allowed).toBe(false);

    // Super Admin can override
    const superAdminClose = evaluateStatusTransition({
      role: "super_admin",
      userId: "super-1",
      ideaCreatedBy: "admin-1",
      fromStatus: "in_progress",
      toStatus: "completed",
    });
    expect(superAdminClose.allowed).toBe(true);
  });

  it("dispatches tailored notifications for re-check request, close, and reopen", () => {
    const recheckNotifs = buildNotificationPayloads({
      actorId: "dev-1",
      actorName: "Dev A",
      actorRole: "developer",
      ideaId: "idea-1",
      ideaCode: "SC-0001",
      ideaTitle: "บั๊กการาจ",
      ideaCreatorId: "admin-1",
      event: "status_changed",
      previousStatus: "in_progress",
      newStatus: "testing",
      assignedDeveloperIds: ["dev-1"],
    });
    expect(recheckNotifs).toHaveLength(1);
    expect(recheckNotifs[0]?.recipient_id).toBe("admin-1");
    expect(recheckNotifs[0]?.title).toContain("ส่งกลับให้รีเช็ค");

    const reopenNotifs = buildNotificationPayloads({
      actorId: "admin-1",
      actorName: "Admin A",
      actorRole: "admin",
      ideaId: "idea-1",
      ideaCode: "SC-0001",
      ideaTitle: "บั๊กการาจ",
      ideaCreatorId: "admin-1",
      event: "status_changed",
      previousStatus: "testing",
      newStatus: "in_progress",
      statusNote: "รถยังหายอยู่",
      assignedDeveloperIds: ["dev-1"],
    });
    expect(reopenNotifs).toHaveLength(1);
    expect(reopenNotifs[0]?.recipient_id).toBe("dev-1");
    expect(reopenNotifs[0]?.body).toContain("รถยังหายอยู่");
  });
});
