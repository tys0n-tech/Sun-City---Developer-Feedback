import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { evaluateUserGate } from "@/lib/auth/gate";
import { escapePostgrestSearch } from "@/lib/search/escape";
import {
  adminSettingsSchema,
  adminUpdateCategorySchema,
} from "@/lib/validation/schemas";
import { signOAuthState } from "@/lib/admin/helpers";
import { sanitizeDownloadImageMime } from "@/lib/security/magic-bytes";
import { sanitizeRedirectPath } from "@/lib/security/redirect";
import { sanitizePreviewHtml } from "@/lib/security/client-sanitize";
import { shouldMarkMessageRead } from "@/lib/chat/reconcile";
import { isRetryableUploadStatus } from "@/lib/upload/chunk-math";
import { SupabaseStorageProvider } from "@/lib/storage/supabase-provider";
import { GoogleDriveStorageProvider } from "@/lib/storage/google-drive-provider";
import type { ResolvedSystemSettings } from "@/lib/settings/service";

const READ = (rel: string) =>
  fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

const DRIVE_SETTINGS: ResolvedSystemSettings = {
  workspace_name: "Sun City - Developer Feedback",
  admins_can_view_all_ideas: true,
  storage_provider: "google_drive",
  storage_fallback_enabled: true,
  google_drive_auth_mode: "oauth",
  google_drive_folder_id: "folder-1",
  google_drive_oauth_client_id: "cid",
  google_drive_oauth_client_secret: "csec",
  google_drive_oauth_refresh_token: "rtok",
  google_drive_oauth_account_email: "a@gmail.com",
  google_drive_service_account_json: "",
  google_drive_service_account_email: "",
  google_drive_chunk_size_bytes: 2 * 1024 * 1024,
  max_file_size_mb: 25,
  allowed_mime_types: ["image/jpeg", "image/png", "image/webp", "image/gif"],
};

describe("Final Review TDD Regression Suite (Critical #1-#5 & Important #6-#15)", () => {
  it("Critical #1: locks down public.users RLS against self-promotion and enforces must_change_password = false", () => {
    const rls = READ("supabase/migrations/0002_rls_policies.sql");
    expect(rls).not.toMatch(/CREATE POLICY users_update_self_policy/i);
    expect(rls).toMatch(/u\.must_change_password\s*=\s*false/i);
  });

  it("Critical #2: removes direct client write RLS policies on API-managed tables and restricts attachment Content-Type", () => {
    const rls = READ("supabase/migrations/0002_rls_policies.sql");
    expect(rls).not.toMatch(/CREATE POLICY upload_sessions_own_policy/i);
    expect(rls).not.toMatch(/CREATE POLICY idea_attachments_insert_policy/i);
    expect(rls).not.toMatch(/CREATE POLICY message_attachments_insert_policy/i);
    expect(rls).not.toMatch(/CREATE POLICY ideas_insert_policy/i);
    expect(rls).not.toMatch(/CREATE POLICY ideas_update_policy/i);
    expect(rls).not.toMatch(/CREATE POLICY messages_insert_policy/i);
    expect(rls).not.toMatch(/CREATE POLICY messages_delete_policy/i);
    expect(rls).toMatch(/upload_sessions_select_own_policy/i);

    expect(sanitizeDownloadImageMime("image/png")).toBe("image/png");
    expect(sanitizeDownloadImageMime("IMAGE/WEBP; charset=utf-8")).toBe("image/webp");
    expect(() => sanitizeDownloadImageMime("text/html")).toThrow();
    expect(() => sanitizeDownloadImageMime("image/svg+xml")).toThrow();
  });

  it("Critical #3: prevents infinite read-receipt loop, ref-stabilizes onIdeaUpdated, and resets state on ideaId change", () => {
    expect(shouldMarkMessageRead("msg-1", null, "visible")).toBe(true);
    expect(shouldMarkMessageRead("msg-1", "msg-1", "visible")).toBe(false);
    expect(shouldMarkMessageRead("msg-2", "msg-1", "hidden")).toBe(false);

    const hookSrc = READ("src/hooks/use-idea-chat.ts");
    expect(hookSrc).toMatch(/onIdeaUpdatedRef/);
    expect(hookSrc).toMatch(/lastMarkedMessageIdRef/);
    expect(hookSrc).toMatch(/setMessages\(\[\]\)/);
  });

  it("Critical #4: middleware preserves signOut cookies on redirect and fails closed on profile check error", () => {
    const mw = READ("src/middleware.ts");
    expect(mw).toMatch(/response\.cookies\.getAll\(\)/);
    expect(mw).toMatch(/error.*suspended/);
    expect(mw).toMatch(/status:\s*503/);
  });

  it("Critical #5: Google Drive OAuth requests drive scope so manually created Drive folders accept uploads", () => {
    const oauthStart = READ(
      "src/app/api/admin/settings/google-drive/oauth/start/route.ts",
    );
    expect(oauthStart).toContain("https://www.googleapis.com/auth/drive ");
    expect(oauthStart).not.toContain("drive.file");
  });

  it("Important #6: adminUpdateCategorySchema omits defaults so partial PATCH never overwrites color/icon/sortOrder", () => {
    const parsed = adminUpdateCategorySchema.parse({ isActive: false });
    expect(parsed).toEqual({ isActive: false });
    expect(parsed.color).toBeUndefined();
    expect(parsed.icon).toBeUndefined();
    expect(parsed.sortOrder).toBeUndefined();
  });

  it("Important #7: Supabase verification deletes 0-byte (HTTP 416) and size-mismatched files, and max_file_size_mb aligns with 50 MB bucket", async () => {
    const deleteSpy416 = vi.fn().mockResolvedValue(undefined);
    const provider416 = new SupabaseStorageProvider({
      downloadPrefixWithMeta: async () => ({
        status: 416,
        bytes: new Uint8Array(),
        totalSize: 0,
      }),
      deleteObjectImpl: deleteSpy416,
    });

    await expect(
      provider416.verifyUploadedObject({
        storageKey: "idea/u1/s1-empty.png",
        declaredMime: "image/png",
        allowedMimes: ["image/png"],
        expectedSize: 1024,
      }),
    ).rejects.toThrow(/signature|ว่าง/i);
    expect(deleteSpy416).toHaveBeenCalledWith("idea/u1/s1-empty.png");

    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const deleteSpySize = vi.fn().mockResolvedValue(undefined);
    const providerSize = new SupabaseStorageProvider({
      downloadPrefixWithMeta: async () => ({
        status: 206,
        bytes: pngHeader,
        totalSize: 50_000,
      }),
      deleteObjectImpl: deleteSpySize,
    });

    await expect(
      providerSize.verifyUploadedObject({
        storageKey: "idea/u1/s1-oversize.png",
        declaredMime: "image/png",
        allowedMimes: ["image/png"],
        expectedSize: 100,
      }),
    ).rejects.toThrow(/ขนาดไฟล์/);
    expect(deleteSpySize).toHaveBeenCalledWith("idea/u1/s1-oversize.png");

    expect(adminSettingsSchema.safeParse({ max_file_size_mb: 50 }).success).toBe(true);
    expect(adminSettingsSchema.safeParse({ max_file_size_mb: 60 }).success).toBe(false);
  });

  it("Important #8: Google Drive queryResumableOffset captures fileId on 200 OK and classifies retryable HTTP statuses", async () => {
    const fetch200 = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "drive-file-99" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const provider = new GoogleDriveStorageProvider(DRIVE_SETTINGS, {
      getAccessToken: async () => "token",
      fetchImpl: fetch200 as unknown as typeof fetch,
    });

    const status = await provider.queryResumableOffset(
      "https://www.googleapis.com/upload/drive/v3/files?upload_id=x",
      1024,
    );
    expect(status).toEqual({
      uploadedBytes: 1024,
      completed: true,
      storageKey: "drive-file-99",
    });

    expect(isRetryableUploadStatus(400)).toBe(false);
    expect(isRetryableUploadStatus(403)).toBe(false);
    expect(isRetryableUploadStatus(410)).toBe(false);
    expect(isRetryableUploadStatus(408)).toBe(true);
    expect(isRetryableUploadStatus(429)).toBe(true);
    expect(isRetryableUploadStatus(503)).toBe(true);
  });

  it("Important #9: exempts /api/avatars/ while locking /api/profile during forced password change", () => {
    const lockedUser = {
      is_active: true,
      deleted_at: null,
      must_change_password: true,
    };
    expect(
      evaluateUserGate(lockedUser, { pathname: "/api/avatars/user-1" }),
    ).toEqual({ ok: true });
    expect(
      evaluateUserGate(lockedUser, { pathname: "/api/profile" }),
    ).toMatchObject({ ok: false, code: "PASSWORD_CHANGE_REQUIRED", status: 403 });
  });

  it("Important #10: blocks protocol-relative and external open redirects on /login", () => {
    expect(sanitizeRedirectPath("//evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/ideas/123?tab=chat")).toBe("/ideas/123?tab=chat");
  });

  it("Important #11: defines CSP header in next.config.ts and sanitizes preview HTML client-side", () => {
    const nextConfig = READ("next.config.ts");
    expect(nextConfig).toContain("Content-Security-Policy");

    const clean = sanitizePreviewHtml(
      '<p>Hello</p><img src=x onerror=alert(1)><script>alert(2)</script><a href="javascript:alert(3)">bad</a><a href="https://suncity.gg">ok</a>',
    );
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("<img");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("https://suncity.gg");
  });

  it("Important #12: rejects empty OAuth HMAC secret and clears cookie on matching OAuth path", () => {
    expect(() => signOAuthState("u1", "")).toThrow();
    const cb = READ(
      "src/app/api/admin/settings/google-drive/oauth/callback/route.ts",
    );
    expect(cb).toContain('path: "/api/admin/settings/google-drive/oauth"');
  });

  it("Important #13 & #14: fails closed on settings DB error, verifies idea access on message delete, syncs triage state, and avoids disabled button inside <a>", () => {
    const settingsSvc = READ("src/lib/settings/service.ts");
    expect(settingsSvc).toMatch(/SETTINGS_FETCH_FAILED/);

    const msgDel = READ(
      "src/app/api/ideas/[id]/messages/[messageId]/route.ts",
    );
    expect(msgDel).toMatch(/canViewIdea/);

    const triage = READ("src/components/ideas/developer-triage-panel.tsx");
    expect(triage).toMatch(/useEffect/);

    const adminSettingsPage = READ("src/app/(app)/admin/settings/page.tsx");
    expect(adminSettingsPage).not.toContain(
      '<a href="/api/admin/settings/google-drive/oauth/start">',
    );
  });

  it("Important #15: strips double quotes in escapePostgrestSearch so PostgREST .or() never breaks", () => {
    expect(escapePostgrestSearch('bug "inventory" test')).toBe(
      "bug inventory test",
    );
  });
});
