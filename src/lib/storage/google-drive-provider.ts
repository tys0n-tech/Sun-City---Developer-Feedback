import { AppError } from "@/lib/errors";
import { sanitizeFileName } from "@/lib/format";
import { assertValidImageMagicBytes } from "@/lib/security/magic-bytes";
import type { ResolvedSystemSettings } from "@/lib/settings/service";
import { normalizeDriveChunkSize } from "@/lib/upload/chunk-math";
import { getGoogleDriveAccessToken } from "./google-drive-auth";
import type {
  InitResumableParams,
  InitResumableResult,
  ReadStreamResult,
  StorageHealthResult,
  StorageProvider,
  UploadChunkParams,
  UploadChunkResult,
} from "./types";

const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3/files";
const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3/files";

export interface GoogleDriveProviderDeps {
  getAccessToken?: () => Promise<string>;
  fetchImpl?: typeof fetch;
}

function parseDriveErrorReason(payload: unknown): {
  reason: string;
  message: string;
} {
  const err = (payload as { error?: { message?: string; errors?: Array<{ reason?: string }> } })
    ?.error;
  return {
    reason: err?.errors?.[0]?.reason ?? "",
    message: err?.message ?? "",
  };
}

export class GoogleDriveStorageProvider implements StorageProvider {
  public readonly provider = "google_drive" as const;
  private readonly settings: ResolvedSystemSettings;
  private readonly fetchImpl: typeof fetch;
  private readonly getAccessTokenFn: () => Promise<string>;

  constructor(
    settings: ResolvedSystemSettings,
    deps: GoogleDriveProviderDeps = {},
  ) {
    this.settings = settings;
    this.fetchImpl = deps.fetchImpl ?? fetch;
    this.getAccessTokenFn =
      deps.getAccessToken ??
      (() => getGoogleDriveAccessToken(this.settings, this.fetchImpl));
  }

  private translateDriveFailure(status: number, payload: unknown): AppError {
    const { reason, message } = parseDriveErrorReason(payload);
    if (
      status === 403 &&
      (reason === "storageQuotaExceeded" ||
        message.toLowerCase().includes("storage quota"))
    ) {
      if (this.settings.google_drive_auth_mode === "service_account") {
        return new AppError(
          "GOOGLE_DRIVE_QUOTA_SERVICE_ACCOUNT",
          "Google Drive ปฏิเสธการอัปโหลด (403 storageQuotaExceeded): บัญชี Service Account มีพื้นที่ 0 GB และอัปโหลดเข้าโฟลเดอร์ My Drive ส่วนตัวไม่ได้ กรุณาเปลี่ยนโหมดเป็น OAuth 2.0 (สำหรับ @gmail.com) หรือใช้โฟลเดอร์ใน Google Workspace Shared Drive",
          403,
        );
      }
      return new AppError(
        "GOOGLE_DRIVE_QUOTA_EXCEEDED",
        "พื้นที่เก็บข้อมูลในบัญชี Google Drive เต็มแล้ว (403 storageQuotaExceeded)",
        403,
      );
    }

    if (status === 404) {
      return new AppError(
        "GOOGLE_DRIVE_FOLDER_NOT_FOUND",
        "ไม่พบ Folder ID ที่ระบุใน Google Drive หรือบัญชียังไม่ได้รับสิทธิ์เข้าถึงโฟลเดอร์นี้",
        404,
      );
    }

    return new AppError(
      "GOOGLE_DRIVE_ERROR",
      `Google Drive API ผิดพลาด (${status}): ${message || "ไม่สามารถดำเนินการได้"}`,
      status >= 400 && status < 500 ? status : 502,
    );
  }

  async initResumableUpload(
    params: InitResumableParams,
  ): Promise<InitResumableResult> {
    const token = await this.getAccessTokenFn();
    const safeName = `${params.sessionId.slice(0, 8)}-${sanitizeFileName(params.fileName)}`;
    const metadata: Record<string, unknown> = {
      name: safeName,
      mimeType: params.mimeType,
      appProperties: {
        sunCityContext: params.context,
        sunCitySessionId: params.sessionId,
      },
    };
    if (this.settings.google_drive_folder_id) {
      metadata.parents = [this.settings.google_drive_folder_id];
    }

    const res = await this.fetchImpl(
      `${DRIVE_UPLOAD_BASE}?uploadType=resumable&supportsAllDrives=true`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": params.mimeType,
          "X-Upload-Content-Length": String(params.totalSize),
        },
        body: JSON.stringify(metadata),
      },
    );

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw this.translateDriveFailure(res.status, errBody);
    }

    const sessionUri = res.headers.get("location");
    if (!sessionUri) {
      throw new AppError(
        "GOOGLE_DRIVE_NO_SESSION_URI",
        "Google Drive ไม่ส่ง Resumable Upload URI กลับมา",
        502,
      );
    }

    return {
      provider: "google_drive",
      uploadMode: "proxied_chunk",
      chunkSize: normalizeDriveChunkSize(
        this.settings.google_drive_chunk_size_bytes,
      ),
      storageKey: null,
      externalSessionUri: sessionUri,
    };
  }

  async uploadChunk(params: UploadChunkParams): Promise<UploadChunkResult> {
    // Inspect magic bytes on chunk 0 BEFORE forwarding a single byte to Google Drive
    if (params.start === 0) {
      assertValidImageMagicBytes(
        params.chunk,
        params.declaredMime,
        params.allowedMimes,
      );
    }

    const token = await this.getAccessTokenFn();
    const res = await this.fetchImpl(params.sessionUri, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": params.declaredMime,
        "Content-Length": String(params.chunk.byteLength),
        "Content-Range": `bytes ${params.start}-${params.end}/${params.totalSize}`,
      },
      body: Buffer.from(params.chunk),
    });

    // 308 Resume Incomplete -> more chunks remaining
    if (res.status === 308) {
      const rangeHeader = res.headers.get("range");
      let uploadedBytes = params.end + 1;
      if (rangeHeader) {
        const match = /bytes=0-(\d+)/i.exec(rangeHeader);
        if (match) {
          uploadedBytes = Number(match[1]) + 1;
        }
      }
      return {
        completed: false,
        uploadedBytes,
      };
    }

    if (res.ok) {
      const fileData = (await res.json()) as { id?: string };
      if (!fileData.id) {
        throw new AppError(
          "GOOGLE_DRIVE_MISSING_FILE_ID",
          "อัปโหลดเสร็จแต่ไม่ได้รับ File ID จาก Google Drive",
          502,
        );
      }
      return {
        completed: true,
        uploadedBytes: params.totalSize,
        storageKey: fileData.id,
      };
    }

    const errBody = await res.json().catch(() => ({}));
    throw this.translateDriveFailure(res.status, errBody);
  }

  async queryResumableOffset(
    sessionUri: string,
    totalSize: number,
  ): Promise<{ uploadedBytes: number; completed: boolean; storageKey?: string }> {
    const token = await this.getAccessTokenFn();
    const res = await this.fetchImpl(sessionUri, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Length": "0",
        "Content-Range": `bytes */${totalSize}`,
      },
    });

    if (res.status === 308) {
      const rangeHeader = res.headers.get("range");
      if (!rangeHeader) {
        return { uploadedBytes: 0, completed: false };
      }
      const match = /bytes=0-(\d+)/i.exec(rangeHeader);
      return {
        uploadedBytes: match ? Number(match[1]) + 1 : 0,
        completed: false,
      };
    }

    if (res.ok) {
      const fileData = (await res.json().catch(() => ({}))) as { id?: string };
      return {
        uploadedBytes: totalSize,
        completed: Boolean(fileData.id),
        storageKey: fileData.id,
      };
    }

    throw new AppError(
      "UPLOAD_SESSION_EXPIRED",
      "เซสชันอัปโหลดบน Google Drive หมดอายุ กรุณาเริ่มอัปโหลดใหม่",
      410,
    );
  }

  async getReadStream(
    storageKey: string,
    mimeType: string,
  ): Promise<ReadStreamResult> {
    const token = await this.getAccessTokenFn();
    const res = await this.fetchImpl(
      `${DRIVE_API_BASE}/${encodeURIComponent(storageKey)}?alt=media&supportsAllDrives=true`,
      {
        headers: { Authorization: `Bearer ${token}` },
      },
    );

    if (!res.ok || !res.body) {
      const errBody = await res.json().catch(() => ({}));
      throw this.translateDriveFailure(res.status, errBody);
    }

    const contentLengthHeader = res.headers.get("content-length");
    return {
      stream: res.body,
      contentType: res.headers.get("content-type") || mimeType,
      contentLength: contentLengthHeader ? Number(contentLengthHeader) : undefined,
    };
  }

  async deleteObject(storageKey: string): Promise<void> {
    const token = await this.getAccessTokenFn();
    await this.fetchImpl(
      `${DRIVE_API_BASE}/${encodeURIComponent(storageKey)}?supportsAllDrives=true`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
  }

  async healthCheck(): Promise<StorageHealthResult> {
    try {
      const token = await this.getAccessTokenFn();
      const folderId = this.settings.google_drive_folder_id;

      if (!folderId) {
        return {
          ok: false,
          provider: "google_drive",
          message: "กรุณาระบุ Google Drive Folder ID ก่อนทดสอบการเชื่อมต่อ",
        };
      }

      const res = await this.fetchImpl(
        `${DRIVE_API_BASE}/${encodeURIComponent(folderId)}?fields=id,name,mimeType,driveId,capabilities(canAddChildren)&supportsAllDrives=true`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        const translated = this.translateDriveFailure(res.status, errBody);
        return {
          ok: false,
          provider: "google_drive",
          message: translated.message,
        };
      }

      const folder = (await res.json()) as {
        id: string;
        name: string;
        mimeType: string;
        driveId?: string;
        capabilities?: { canAddChildren?: boolean };
      };

      if (folder.mimeType !== "application/vnd.google-apps.folder") {
        return {
          ok: false,
          provider: "google_drive",
          message: "ID ที่ระบุไม่ใช่โฟลเดอร์ Google Drive",
        };
      }

      if (folder.capabilities?.canAddChildren === false) {
        return {
          ok: false,
          provider: "google_drive",
          message: `ไม่มีสิทธิ์อัปโหลดไฟล์เข้าโฟลเดอร์ "${folder.name}" กรุณาตั้งสิทธิ์ Editor ให้บัญชีนี้`,
        };
      }

      if (
        this.settings.google_drive_auth_mode === "service_account" &&
        !folder.driveId
      ) {
        return {
          ok: false,
          provider: "google_drive",
          message: `โฟลเดอร์ "${folder.name}" อยู่ใน My Drive ส่วนตัว (ไม่ใช่ Shared Drive) — โหมด Service Account จะติด 403 storageQuotaExceeded กรุณาเปลี่ยนเป็นโหมด OAuth 2.0 หรือย้ายโฟลเดอร์เข้า Google Workspace Shared Drive`,
          details: { folderName: folder.name, isSharedDrive: false },
        };
      }

      return {
        ok: true,
        provider: "google_drive",
        message: `เชื่อมต่อ Google Drive โฟลเดอร์ "${folder.name}" สำเร็จ (โหมด ${
          this.settings.google_drive_auth_mode === "oauth"
            ? "OAuth 2.0"
            : "Shared Drive Service Account"
        })`,
        details: {
          folderId: folder.id,
          folderName: folder.name,
          isSharedDrive: Boolean(folder.driveId),
          chunkSizeBytes: normalizeDriveChunkSize(
            this.settings.google_drive_chunk_size_bytes,
          ),
        },
      };
    } catch (err) {
      return {
        ok: false,
        provider: "google_drive",
        message:
          err instanceof Error
            ? err.message
            : "ไม่สามารถเชื่อมต่อ Google Drive ได้",
      };
    }
  }
}
