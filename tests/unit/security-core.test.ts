import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import {
  assertValidImageMagicBytes,
  detectImageMimeFromBytes,
} from "@/lib/security/magic-bytes";
import { sanitizeIdeaHtml } from "@/lib/security/sanitize";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  canDeleteIdea,
  canDeleteMessage,
  canEditIdea,
  canManageAdmin,
  canManageWorkflow,
  canViewIdea,
} from "@/lib/security/rbac";
import { changeStatusSchema } from "@/lib/validation/schemas";
import { extractMentionUsernames } from "@/lib/chat/mentions";
import { escapePostgrestSearch } from "@/lib/search/escape";

const TEST_HEX_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

describe("Task 3: Security core, validation, sanitization, RBAC, and mentions", () => {
  it("encrypts and decrypts secrets with AES-256-GCM and rejects tampered ciphertext", () => {
    const encrypted = encryptSecret('{"private_key":"secret"}', TEST_HEX_KEY);
    expect(encrypted.startsWith("v1:")).toBe(true);
    expect(decryptSecret(encrypted, TEST_HEX_KEY)).toBe('{"private_key":"secret"}');

    const tampered = `${encrypted.slice(0, -2)}00`;
    expect(() => decryptSecret(tampered, TEST_HEX_KEY)).toThrow();
  });

  it("Review Focus #1: validates real image magic bytes and rejects spoofed HTML or empty buffers", () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const webpBytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x12, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const gifBytes = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    const htmlSpoof = new TextEncoder().encode("<html><script>alert(1)</script></html>");

    expect(detectImageMimeFromBytes(pngBytes)).toBe("image/png");
    expect(detectImageMimeFromBytes(jpgBytes)).toBe("image/jpeg");
    expect(detectImageMimeFromBytes(webpBytes)).toBe("image/webp");
    expect(detectImageMimeFromBytes(gifBytes)).toBe("image/gif");
    expect(detectImageMimeFromBytes(htmlSpoof)).toBeNull();
    expect(detectImageMimeFromBytes(new Uint8Array())).toBeNull();

    expect(() =>
      assertValidImageMagicBytes(pngBytes, "image/png", ["image/png", "image/jpeg"]),
    ).not.toThrow();

    // Spoofed HTML declared as PNG
    expect(() =>
      assertValidImageMagicBytes(htmlSpoof, "image/png", ["image/png"]),
    ).toThrow(/signature|ประเภทไฟล์/i);

    // Empty 0-byte payload
    expect(() =>
      assertValidImageMagicBytes(new Uint8Array(), "image/png", ["image/png"]),
    ).toThrow();

    // MIME mismatch: JPEG bytes declared as PNG
    expect(() =>
      assertValidImageMagicBytes(jpgBytes, "image/png", ["image/png", "image/jpeg"]),
    ).toThrow();
  });

  it("Review Focus #5: strips XSS vectors from rich text HTML and preserves safe formatting", () => {
    const raw =
      '<p>สวัสดี <strong>Sun City</strong></p><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><a href="https://example.com/docs">ok</a>';
    const { html, text } = sanitizeIdeaHtml(raw);

    expect(html).not.toContain("<img");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("<strong>Sun City</strong>");
    expect(html).toContain('href="https://example.com/docs"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(text).toContain("สวัสดี Sun City");
    expect(text).toContain("ok");
  });

  it("Review Focus #5: escapes PostgREST wildcards and operators while keeping Thai text", () => {
    expect(escapePostgrestSearch("บั๊ก 50%, (test)_job*")).toBe("บั๊ก 50\\% test\\_job");
  });

  it("validates changeStatusSchema requiring note >= 5 chars when status is rejected", () => {
    expect(changeStatusSchema.safeParse({ status: "rejected", note: "" }).success).toBe(false);
    expect(changeStatusSchema.safeParse({ status: "rejected", note: "123" }).success).toBe(false);
    expect(
      changeStatusSchema.safeParse({ status: "rejected", note: "ซ้ำกับงาน SC-0012" }).success,
    ).toBe(true);
    expect(changeStatusSchema.safeParse({ status: "in_progress" }).success).toBe(true);
  });

  it("extracts unique lowercase @mention usernames and ignores email addresses", () => {
    const mentions = extractMentionUsernames(
      "ฝากดูด้วย @Dev_Alex และ @admin_01! ติดต่อ dev@suncity.local @dev_alex",
    );
    expect(mentions).toEqual(["dev_alex", "admin_01"]);
  });

  it("enforces complete RBAC permission matrix across Admin, Developer, and Super Admin", () => {
    // View ideas
    expect(canViewIdea("admin", "u1", "u2", true)).toBe(true);
    expect(canViewIdea("admin", "u1", "u2", false)).toBe(false);
    expect(canViewIdea("admin", "u1", "u1", false)).toBe(true);
    expect(canViewIdea("developer", "u1", "u2", false)).toBe(true);
    expect(canViewIdea("super_admin", "u1", "u2", false)).toBe(true);

    // Edit/delete ideas
    expect(canEditIdea("admin", "u1", "u1", "submitted")).toBe(true);
    expect(canEditIdea("admin", "u1", "u1", "in_progress")).toBe(false);
    expect(canEditIdea("super_admin", "u9", "u1", "completed")).toBe(true);
    expect(canDeleteIdea("admin", "u1", "u1", "submitted")).toBe(true);
    expect(canDeleteIdea("admin", "u1", "u1", "under_review")).toBe(false);
    expect(canDeleteIdea("super_admin", "u9", "u1", "completed")).toBe(true);

    // Workflow & admin
    expect(canManageWorkflow("admin")).toBe(false);
    expect(canManageWorkflow("developer")).toBe(true);
    expect(canManageWorkflow("super_admin")).toBe(true);
    expect(canManageAdmin("developer")).toBe(false);
    expect(canManageAdmin("super_admin")).toBe(true);

    // Message soft-delete
    expect(canDeleteMessage("admin", "u1", "u1")).toBe(true);
    expect(canDeleteMessage("admin", "u1", "u2")).toBe(false);
    expect(canDeleteMessage("developer", "u1", "u2")).toBe(false);
    expect(canDeleteMessage("super_admin", "u9", "u2")).toBe(true);
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-limit-${Date.now()}`;
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 10_000).allowed).toBe(false);
  });
});
