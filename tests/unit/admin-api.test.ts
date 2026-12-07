import { describe, expect, it } from "vitest";
import {
  buildDeletedAuthEmail,
  generateTemporaryPassword,
  verifyOAuthStateCookie,
  signOAuthState,
} from "@/lib/admin/helpers";

describe("Task 9: Super Admin helpers (temporary passwords, soft-delete email release, OAuth CSRF state)", () => {
  it("generates strong temporary passwords (>=14 chars with upper, lower, digit, symbol)", () => {
    for (let i = 0; i < 10; i++) {
      const pw = generateTemporaryPassword();
      expect(pw.length).toBeGreaterThanOrEqual(14);
      expect(pw).toMatch(/[A-Z]/);
      expect(pw).toMatch(/[a-z]/);
      expect(pw).toMatch(/[0-9]/);
      expect(pw).toMatch(/[!@#$%^&*_-]/);
    }
  });

  it("builds unique soft-delete auth email to release original email for reuse", () => {
    expect(buildDeletedAuthEmail("abc-123")).toBe(
      "deleted+abc-123@deleted.suncity.local",
    );
  });

  it("signs and verifies Google Drive OAuth CSRF state and rejects tampered/mismatched state", () => {
    const secret =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const { state, cookieValue } = signOAuthState("user-1", secret);

    expect(verifyOAuthStateCookie(state, cookieValue, "user-1", secret)).toBe(true);
    expect(verifyOAuthStateCookie("wrong-state", cookieValue, "user-1", secret)).toBe(false);
    expect(verifyOAuthStateCookie(state, cookieValue, "user-2", secret)).toBe(false);
    expect(verifyOAuthStateCookie(state, "tampered", "user-1", secret)).toBe(false);
  });
});
