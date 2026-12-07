import { describe, expect, it } from "vitest";
import { evaluateUserGate } from "@/lib/auth/session";
import { buildNotificationPayloads } from "@/lib/notifications/dispatcher";
import { maskSystemSettings, type ResolvedSystemSettings } from "@/lib/settings/service";

describe("Task 4: Auth gate, settings masking, and notification deduplication", () => {
  it("Review Focus #4: blocks suspended/deleted users and enforces must_change_password gate", () => {
    expect(
      evaluateUserGate(
        { is_active: false, deleted_at: null, must_change_password: false },
        { pathname: "/api/ideas" },
      ),
    ).toEqual({
      ok: false,
      code: "ACCOUNT_SUSPENDED",
      status: 403,
      message: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อ Super Admin",
    });

    expect(
      evaluateUserGate(
        { is_active: true, deleted_at: "2026-12-01T00:00:00Z", must_change_password: false },
        { pathname: "/api/ideas" },
      ),
    ).toEqual({
      ok: false,
      code: "ACCOUNT_SUSPENDED",
      status: 403,
      message: "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อ Super Admin",
    });

    // must_change_password blocks regular routes
    expect(
      evaluateUserGate(
        { is_active: true, deleted_at: null, must_change_password: true },
        { pathname: "/api/ideas" },
      ),
    ).toEqual({
      ok: false,
      code: "PASSWORD_CHANGE_REQUIRED",
      status: 403,
      message: "กรุณาเปลี่ยนรหัสผ่านชั่วคราวก่อนใช้งานระบบ",
    });

    // but allows password change, auth/me, and logout
    expect(
      evaluateUserGate(
        { is_active: true, deleted_at: null, must_change_password: true },
        { pathname: "/api/profile/password", allowForcePasswordChange: true },
      ),
    ).toEqual({ ok: true });
    expect(
      evaluateUserGate(
        { is_active: true, deleted_at: null, must_change_password: true },
        { pathname: "/api/auth/logout" },
      ),
    ).toEqual({ ok: true });
  });

  it("deduplicates notification recipients and never notifies the actor", () => {
    const payloads = buildNotificationPayloads({
      actorId: "dev-1",
      actorName: "Dev Alex",
      actorRole: "developer",
      ideaId: "idea-1",
      ideaCode: "SC-0001",
      ideaTitle: "แก้บั๊กรถหาย",
      ideaCreatorId: "admin-1",
      event: "message",
      messageId: "msg-1",
      messagePreview: "@admin_one แก้เสร็จแล้วครับ",
      assignedDeveloperIds: ["dev-1", "dev-2"],
      participantIds: ["admin-1", "dev-1", "dev-2"],
      mentionedUserIds: ["admin-1", "dev-1"],
    });

    // Actor (dev-1) is never notified
    expect(payloads.find((p) => p.recipient_id === "dev-1")).toBeUndefined();

    // admin-1 was both idea creator (developer_reply) AND mentioned -> gets ONE 'mention' notification, not duplicates
    const adminNotifs = payloads.filter((p) => p.recipient_id === "admin-1");
    expect(adminNotifs).toHaveLength(1);
    expect(adminNotifs[0].type).toBe("mention");

    // dev-2 gets 'new_message'
    const dev2Notifs = payloads.filter((p) => p.recipient_id === "dev-2");
    expect(dev2Notifs).toHaveLength(1);
    expect(dev2Notifs[0].type).toBe("new_message");
  });

  it("masks all sensitive Google Drive secrets in public settings", () => {
    const resolved: ResolvedSystemSettings = {
      workspace_name: "Sun City - Developer Feedback",
      admins_can_view_all_ideas: true,
      storage_provider: "google_drive",
      storage_fallback_enabled: true,
      google_drive_auth_mode: "oauth",
      google_drive_folder_id: "folder-123",
      google_drive_oauth_client_id: "client-id.apps.googleusercontent.com",
      google_drive_oauth_client_secret: "SUPER_SECRET_CLIENT",
      google_drive_oauth_refresh_token: "SUPER_SECRET_REFRESH",
      google_drive_oauth_account_email: "suncity@gmail.com",
      google_drive_service_account_json: '{"private_key":"TOP_SECRET"}',
      google_drive_service_account_email: "sa@proj.iam.gserviceaccount.com",
      google_drive_chunk_size_bytes: 2097152,
      max_file_size_mb: 25,
      allowed_mime_types: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    };

    const masked = maskSystemSettings(resolved);
    const serialized = JSON.stringify(masked);
    expect(serialized).not.toContain("SUPER_SECRET_CLIENT");
    expect(serialized).not.toContain("SUPER_SECRET_REFRESH");
    expect(serialized).not.toContain("TOP_SECRET");
    expect(masked.google_drive_oauth_configured).toBe(true);
    expect(masked.google_drive_oauth_connected).toBe(true);
    expect(masked.google_drive_service_account_configured).toBe(true);
    expect(masked.google_drive_oauth_account_email).toBe("suncity@gmail.com");
  });
});
