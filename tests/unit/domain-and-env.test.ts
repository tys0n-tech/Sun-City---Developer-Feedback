import { describe, expect, it } from "vitest";
import { IDEA_PRIORITY_META, IDEA_STATUS_META } from "@/types/domain";
import {
  formatAuthorName,
  formatFileSize,
  formatIdeaCode,
  sanitizeFileName,
} from "@/lib/format";
import { AppError, jsonError, jsonOk } from "@/lib/errors";

describe("Task 1: Domain metadata, formatters, and error envelopes", () => {
  it("formats Sun City idea codes with SC- prefix and zero-padding", () => {
    expect(formatIdeaCode(1)).toBe("SC-0001");
    expect(formatIdeaCode(42)).toBe("SC-0042");
    expect(formatIdeaCode(12345)).toBe("SC-12345");
  });

  it("formats active and soft-deleted author names", () => {
    expect(
      formatAuthorName({ display_name: "Somchai", deleted_at: null }),
    ).toBe("Somchai");
    expect(
      formatAuthorName({
        display_name: "Somchai",
        deleted_at: "2026-12-01T00:00:00Z",
      }),
    ).toBe("Somchai (บัญชีถูกลบ)");
  });

  it("sanitizes filenames against path traversal and unsafe characters", () => {
    expect(sanitizeFileName("../../evil name (1).png")).toBe("evil_name_1.png");
    expect(sanitizeFileName("   ")).toBe("file");
  });

  it("formats human-readable byte sizes", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(1024)).toBe("1.0 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
  });

  it("exposes all 8 idea statuses and 4 priorities", () => {
    expect(Object.keys(IDEA_STATUS_META)).toEqual([
      "submitted",
      "under_review",
      "approved",
      "in_progress",
      "testing",
      "completed",
      "rejected",
      "on_hold",
    ]);
    expect(Object.keys(IDEA_PRIORITY_META)).toEqual([
      "low",
      "normal",
      "high",
      "critical",
    ]);
  });

  it("serializes AppError and jsonOk with consistent envelopes", async () => {
    const errRes = jsonError(new AppError("FORBIDDEN", "Denied", 403));
    expect(errRes.status).toBe(403);
    await expect(errRes.json()).resolves.toEqual({
      error: { code: "FORBIDDEN", message: "Denied" },
    });

    const okRes = jsonOk({ id: "abc" }, 201);
    expect(okRes.status).toBe(201);
    await expect(okRes.json()).resolves.toEqual({
      data: { id: "abc" },
    });
  });
});
