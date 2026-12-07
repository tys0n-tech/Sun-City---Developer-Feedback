import { describe, expect, it, vi } from "vitest";
import {
  computeChunkRanges,
  normalizeDriveChunkSize,
  parseContentRangeHeader,
} from "@/lib/upload/chunk-math";
import { GoogleDriveStorageProvider } from "@/lib/storage/google-drive-provider";
import { SupabaseStorageProvider } from "@/lib/storage/supabase-provider";
import { initUploadWithFallback } from "@/lib/storage/factory";
import type { ResolvedSystemSettings } from "@/lib/settings/service";
import type { StorageProvider } from "@/lib/storage/types";

const BASE_SETTINGS: ResolvedSystemSettings = {
  workspace_name: "Sun City - Developer Feedback",
  admins_can_view_all_ideas: true,
  storage_provider: "google_drive",
  storage_fallback_enabled: true,
  google_drive_auth_mode: "service_account",
  google_drive_folder_id: "folder-abc",
  google_drive_oauth_client_id: "",
  google_drive_oauth_client_secret: "",
  google_drive_oauth_refresh_token: "",
  google_drive_oauth_account_email: "",
  google_drive_service_account_json: "",
  google_drive_service_account_email: "sa@test.iam.gserviceaccount.com",
  google_drive_chunk_size_bytes: 2 * 1024 * 1024,
  max_file_size_mb: 25,
  allowed_mime_types: ["image/jpeg", "image/png", "image/webp", "image/gif"],
};

describe("Task 5: Pluggable storage and chunked/resumable upload engine", () => {
  it("normalizes Google Drive chunk sizes to exact 256 KB multiples between 1 MB and 4 MB", () => {
    expect(normalizeDriveChunkSize(2 * 1024 * 1024)).toBe(2 * 1024 * 1024);
    expect(normalizeDriveChunkSize(300_000)).toBe(1024 * 1024);
    expect(normalizeDriveChunkSize(10 * 1024 * 1024)).toBe(4 * 1024 * 1024);
    expect(normalizeDriveChunkSize(2 * 1024 * 1024 + 12345) % 262_144).toBe(0);
  });

  it("computes resumable chunk byte ranges from any confirmed offset", () => {
    const ranges = computeChunkRanges(5_000_000, 2_097_152, 2_097_152);
    expect(ranges).toEqual([
      { index: 1, start: 2_097_152, end: 4_194_303, size: 2_097_152 },
      { index: 2, start: 4_194_304, end: 4_999_999, size: 805_696 },
    ]);
  });

  it("parses Content-Range headers strictly", () => {
    expect(parseContentRangeHeader("bytes 0-2097151/5000000")).toEqual({
      start: 0,
      end: 2097151,
      total: 5000000,
    });
    expect(() => parseContentRangeHeader("invalid")).toThrow();
  });

  it("Review Focus #1: Google Drive provider rejects spoofed HTML on chunk 0 BEFORE calling Drive fetch", async () => {
    const fetchSpy = vi.fn();
    const provider = new GoogleDriveStorageProvider(BASE_SETTINGS, {
      getAccessToken: async () => "fake-token",
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });

    const spoofedHtml = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    await expect(
      provider.uploadChunk({
        sessionUri: "https://www.googleapis.com/upload/drive/v3/files?upload_id=1",
        chunk: spoofedHtml,
        start: 0,
        end: spoofedHtml.length - 1,
        totalSize: spoofedHtml.length,
        declaredMime: "image/png",
        allowedMimes: ["image/png", "image/jpeg"],
      }),
    ).rejects.toThrow(/signature|ประเภทไฟล์/i);

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("Review Focus #1: Supabase provider deletes spoofed file immediately during post-upload verification", async () => {
    const deleteSpy = vi.fn().mockResolvedValue(undefined);
    const spoofed = new TextEncoder().encode("<html>evil</html>");
    const provider = new SupabaseStorageProvider({
      downloadPrefixBytes: async () => spoofed,
      deleteObjectImpl: deleteSpy,
    });

    await expect(
      provider.verifyUploadedObject({
        storageKey: "idea/u1/s1-evil.png",
        declaredMime: "image/png",
        allowedMimes: ["image/png"],
      }),
    ).rejects.toThrow(/signature|ประเภทไฟล์/i);

    expect(deleteSpy).toHaveBeenCalledWith("idea/u1/s1-evil.png");
  });

  it("Review Focus #3: translates Google Drive 403 storageQuotaExceeded in Service Account mode to actionable error", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          error: {
            code: 403,
            message: "Service Accounts do not have storage quota.",
            errors: [{ reason: "storageQuotaExceeded" }],
          },
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      ),
    );

    const provider = new GoogleDriveStorageProvider(BASE_SETTINGS, {
      getAccessToken: async () => "fake-token",
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });

    await expect(
      provider.initResumableUpload({
        sessionId: "s1",
        userId: "u1",
        context: "idea",
        fileName: "bug.png",
        mimeType: "image/png",
        totalSize: 1024,
      }),
    ).rejects.toThrow(/OAuth 2\.0|Shared Drive/i);
  });

  it("Review Focus #3: initUploadWithFallback falls back cleanly to Supabase Storage when Drive init fails", async () => {
    const failingDrive = {
      provider: "google_drive",
      initResumableUpload: vi.fn().mockRejectedValue(new Error("Drive quota exceeded")),
    } as unknown as StorageProvider;

    const workingSupabase = {
      provider: "supabase",
      initResumableUpload: vi.fn().mockResolvedValue({
        provider: "supabase",
        uploadMode: "tus",
        chunkSize: 6 * 1024 * 1024,
        storageKey: "idea/u1/s1-bug.png",
        tusEndpoint: "https://proj.supabase.co/storage/v1/upload/resumable",
        bucketName: "nexus-attachments",
      }),
    } as unknown as StorageProvider;

    const result = await initUploadWithFallback(
      BASE_SETTINGS,
      {
        sessionId: "s1",
        userId: "u1",
        context: "idea",
        fileName: "bug.png",
        mimeType: "image/png",
        totalSize: 1024,
      },
      {
        google_drive: failingDrive,
        supabase: workingSupabase,
      },
    );

    expect(result.provider).toBe("supabase");
    expect(result.fallbackUsed).toBe(true);
    expect(workingSupabase.initResumableUpload).toHaveBeenCalledOnce();
  });
});
