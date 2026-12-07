import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getPublicEnv } from "@/lib/env";
import { sanitizeFileName } from "@/lib/format";
import { assertValidImageMagicBytes } from "@/lib/security/magic-bytes";
import { AppError } from "@/lib/errors";
import { SUPABASE_TUS_CHUNK_BYTES } from "@/lib/upload/chunk-math";
import type {
  InitResumableParams,
  InitResumableResult,
  ReadStreamResult,
  StorageHealthResult,
  StorageProvider,
  VerifyObjectParams,
} from "./types";

export const SUPABASE_ATTACHMENTS_BUCKET = "nexus-attachments";

export interface PrefixDownloadMeta {
  status: number;
  bytes: Uint8Array;
  totalSize?: number;
}

export interface SupabaseProviderDeps {
  downloadPrefixBytes?: (storageKey: string) => Promise<Uint8Array>;
  downloadPrefixWithMeta?: (storageKey: string) => Promise<PrefixDownloadMeta>;
  deleteObjectImpl?: (storageKey: string) => Promise<void>;
}

function parseTotalSizeFromHeaders(headers: Headers): number | undefined {
  const contentRange = headers.get("content-range");
  if (contentRange) {
    const match = /\/(\d+)$/.exec(contentRange.trim());
    if (match) return Number(match[1]);
  }
  const contentLength = headers.get("content-length");
  if (contentLength && /^\d+$/.test(contentLength.trim())) {
    return Number(contentLength.trim());
  }
  return undefined;
}

export class SupabaseStorageProvider implements StorageProvider {
  public readonly provider = "supabase" as const;
  private readonly deps: SupabaseProviderDeps;

  constructor(deps: SupabaseProviderDeps = {}) {
    this.deps = deps;
  }

  async initResumableUpload(
    params: InitResumableParams,
  ): Promise<InitResumableResult> {
    const { supabaseUrl } = getPublicEnv();
    const safeName = sanitizeFileName(params.fileName);
    const storageKey = `${params.context}/${params.userId}/${params.sessionId}-${safeName}`;

    return {
      provider: "supabase",
      uploadMode: "tus",
      chunkSize: SUPABASE_TUS_CHUNK_BYTES,
      storageKey,
      bucketName: SUPABASE_ATTACHMENTS_BUCKET,
      tusEndpoint: `${supabaseUrl.replace(/\/$/, "")}/storage/v1/upload/resumable`,
    };
  }

  async verifyUploadedObject(params: VerifyObjectParams): Promise<void> {
    let meta: PrefixDownloadMeta;

    if (this.deps.downloadPrefixWithMeta) {
      meta = await this.deps.downloadPrefixWithMeta(params.storageKey);
    } else if (this.deps.downloadPrefixBytes) {
      const bytes = await this.deps.downloadPrefixBytes(params.storageKey);
      meta = { status: 206, bytes };
    } else {
      const admin = createAdminSupabaseClient();
      const { data: signed, error: signErr } = await admin.storage
        .from(SUPABASE_ATTACHMENTS_BUCKET)
        .createSignedUrl(params.storageKey, 60);

      if (signErr || !signed?.signedUrl) {
        throw new AppError(
          "UPLOAD_OBJECT_NOT_FOUND",
          "ไม่พบไฟล์ที่อัปโหลดใน Supabase Storage",
          404,
        );
      }

      const res = await fetch(signed.signedUrl, {
        headers: { Range: "bytes=0-31" },
      });
      const bytes = res.ok
        ? new Uint8Array(await res.arrayBuffer())
        : new Uint8Array();
      meta = {
        status: res.status,
        bytes,
        totalSize: parseTotalSizeFromHeaders(res.headers),
      };
    }

    try {
      // HTTP 416 Range Not Satisfiable occurs on 0-byte objects -> delete immediately
      if (meta.status === 416) {
        throw new AppError(
          "INVALID_FILE_SIGNATURE",
          "ไฟล์ว่างเปล่า (0 bytes) ไม่สามารถอัปโหลดได้",
          400,
        );
      }

      if (meta.status < 200 || meta.status >= 300) {
        throw new AppError(
          "UPLOAD_VERIFY_FAILED",
          "ไม่สามารถตรวจสอบไฟล์ที่อัปโหลดได้",
          400,
        );
      }

      if (
        params.expectedSize !== undefined &&
        meta.totalSize !== undefined &&
        meta.totalSize !== params.expectedSize
      ) {
        throw new AppError(
          "FILE_SIZE_MISMATCH",
          "ขนาดไฟล์ที่อัปโหลดไม่ตรงกับที่แจ้งไว้ (ไฟล์ถูกลบออกเพื่อความปลอดภัย)",
          400,
        );
      }

      assertValidImageMagicBytes(
        meta.bytes,
        params.declaredMime,
        params.allowedMimes,
      );
    } catch (err) {
      await this.deleteObject(params.storageKey).catch(() => {});
      throw err;
    }
  }

  async getReadStream(
    storageKey: string,
    mimeType: string,
  ): Promise<ReadStreamResult> {
    const admin = createAdminSupabaseClient();
    const { data, error } = await admin.storage
      .from(SUPABASE_ATTACHMENTS_BUCKET)
      .createSignedUrl(storageKey, 60);

    if (error || !data?.signedUrl) {
      throw new AppError(
        "ATTACHMENT_NOT_FOUND",
        "ไม่พบไฟล์แนบในระบบจัดเก็บข้อมูล",
        404,
      );
    }

    return {
      redirectUrl: data.signedUrl,
      contentType: mimeType,
    };
  }

  async deleteObject(storageKey: string): Promise<void> {
    if (this.deps.deleteObjectImpl) {
      await this.deps.deleteObjectImpl(storageKey);
      return;
    }
    const admin = createAdminSupabaseClient();
    await admin.storage.from(SUPABASE_ATTACHMENTS_BUCKET).remove([storageKey]);
  }

  async healthCheck(): Promise<StorageHealthResult> {
    try {
      const admin = createAdminSupabaseClient();
      const { data, error } = await admin.storage.getBucket(
        SUPABASE_ATTACHMENTS_BUCKET,
      );
      if (error || !data) {
        return {
          ok: false,
          provider: "supabase",
          message: `ไม่พบ Bucket "${SUPABASE_ATTACHMENTS_BUCKET}" ใน Supabase Storage (${error?.message ?? "กรุณารัน Migration 0003"})`,
        };
      }
      return {
        ok: true,
        provider: "supabase",
        message: `เชื่อมต่อ Supabase Storage (${data.name}) สำเร็จ — โหมด TUS Resumable 6 MB`,
        details: { bucket: data.name, public: data.public },
      };
    } catch (err) {
      return {
        ok: false,
        provider: "supabase",
        message:
          err instanceof Error
            ? err.message
            : "ไม่สามารถเชื่อมต่อ Supabase Storage ได้",
      };
    }
  }
}
