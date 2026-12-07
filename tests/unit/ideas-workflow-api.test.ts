import { describe, expect, it } from "vitest";
import { buildIdeasFilterSpec, sortIdeasBySpec } from "@/lib/ideas/query";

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
});
