import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REQUIRED_PAGES = [
  "src/app/(auth)/login/page.tsx",
  "src/app/(app)/dashboard/page.tsx",
  "src/app/(app)/ideas/page.tsx",
  "src/app/(app)/ideas/create/page.tsx",
  "src/app/(app)/ideas/[id]/page.tsx",
  "src/app/(app)/my-ideas/page.tsx",
  "src/app/(app)/notifications/page.tsx",
  "src/app/(app)/profile/page.tsx",
  "src/app/(app)/admin/users/page.tsx",
  "src/app/(app)/admin/settings/page.tsx",
  "src/app/(app)/admin/activity-logs/page.tsx",
];

const REQUIRED_API_ROUTES = [
  "src/app/api/auth/login/route.ts",
  "src/app/api/auth/logout/route.ts",
  "src/app/api/auth/me/route.ts",
  "src/app/api/profile/route.ts",
  "src/app/api/profile/password/route.ts",
  "src/app/api/dashboard/route.ts",
  "src/app/api/ideas/route.ts",
  "src/app/api/ideas/[id]/route.ts",
  "src/app/api/ideas/[id]/status/route.ts",
  "src/app/api/ideas/[id]/assignments/route.ts",
  "src/app/api/ideas/[id]/resolution/route.ts",
  "src/app/api/ideas/[id]/messages/route.ts",
  "src/app/api/ideas/[id]/messages/[messageId]/route.ts",
  "src/app/api/ideas/[id]/read/route.ts",
  "src/app/api/uploads/init/route.ts",
  "src/app/api/uploads/[sessionId]/chunk/route.ts",
  "src/app/api/uploads/[sessionId]/status/route.ts",
  "src/app/api/uploads/[sessionId]/complete/route.ts",
  "src/app/api/uploads/[sessionId]/route.ts",
  "src/app/api/attachments/[kind]/[id]/route.ts",
  "src/app/api/avatars/[userId]/route.ts",
  "src/app/api/notifications/route.ts",
  "src/app/api/notifications/[id]/read/route.ts",
  "src/app/api/notifications/read-all/route.ts",
  "src/app/api/categories/route.ts",
  "src/app/api/users/directory/route.ts",
  "src/app/api/admin/users/route.ts",
  "src/app/api/admin/users/[id]/route.ts",
  "src/app/api/admin/users/[id]/suspend/route.ts",
  "src/app/api/admin/users/[id]/reset-password/route.ts",
  "src/app/api/admin/categories/route.ts",
  "src/app/api/admin/categories/[id]/route.ts",
  "src/app/api/admin/settings/route.ts",
  "src/app/api/admin/settings/storage/test/route.ts",
  "src/app/api/admin/settings/google-drive/oauth/start/route.ts",
  "src/app/api/admin/settings/google-drive/oauth/callback/route.ts",
  "src/app/api/admin/settings/google-drive/disconnect/route.ts",
  "src/app/api/admin/activity-logs/route.ts",
];

describe("Task 12: Complete 11 UI routes, all backend API routes, and README", () => {
  it("contains all 11 required UI pages", () => {
    for (const rel of REQUIRED_PAGES) {
      expect(
        fs.existsSync(path.resolve(process.cwd(), rel)),
        `Missing required page: ${rel}`,
      ).toBe(true);
    }
  });

  it("contains all 38 required API route handlers", () => {
    for (const rel of REQUIRED_API_ROUTES) {
      expect(
        fs.existsSync(path.resolve(process.cwd(), rel)),
        `Missing API route: ${rel}`,
      ).toBe(true);
    }
  });

  it("contains installation and deployment README for Sun City - Developer Feedback", () => {
    const readme = fs.readFileSync(
      path.resolve(process.cwd(), "README.md"),
      "utf8",
    );
    expect(readme).toContain("Sun City - Developer Feedback");
    expect(readme).toContain("pnpm seed:admin");
    expect(readme).toContain("OAuth 2.0");
    expect(readme).toContain("Service Account");
  });
});
