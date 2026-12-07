import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getNavigationItems } from "@/lib/navigation";

describe("Task 10: Apple design tokens and role-scoped navigation", () => {
  it("defines exact Apple Design System hex tokens in src/app/globals.css", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/globals.css"),
      "utf8",
    );
    expect(css.toUpperCase()).toContain("#F5F5F7");
    expect(css.toUpperCase()).toContain("#FFFFFF");
    expect(css.toUpperCase()).toContain("#007AFF");
    expect(css.toUpperCase()).toContain("#1D1D1F");
    expect(css.toUpperCase()).toContain("#86868B");
    expect(css.toUpperCase()).toContain("#E5E5EA");
  });

  it("exposes /admin navigation items strictly for super_admin role", () => {
    const adminNav = getNavigationItems("admin");
    const devNav = getNavigationItems("developer");
    const superNav = getNavigationItems("super_admin");

    expect(adminNav.admin.length).toBe(0);
    expect(devNav.admin.length).toBe(0);
    expect(superNav.admin.map((i) => i.href)).toEqual([
      "/admin/users",
      "/admin/settings",
      "/admin/activity-logs",
    ]);
    expect(adminNav.primary.map((i) => i.href)).toEqual([
      "/dashboard",
      "/ideas",
      "/my-ideas",
      "/notifications",
      "/profile",
    ]);
  });
});
