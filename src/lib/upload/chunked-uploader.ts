"use client";

import * as tus from "tus-js-client";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { computeChunkRanges } from "@/lib/upload/chunk-math";
import type { StorageProviderType, UploadContext } from "@/types/database";

export type UploadTaskState =
  | "idle"
  | "initializing"
  | "uploading"
  | "paused"
  | "verifying"
  | "completed"
  | "error";

export interface UploadProgressEvent {
  sessionId?: string;
  provider?: StorageProviderType;
  uploadedBytes: number;
  totalBytes: number;
  percent: number;
  chunkIndex: number;
  totalChunks: number;
  state: UploadTaskState;
  error?: string;
}

export interface ChunkedUploadResult {
  sessionId: string;
  provider: StorageProviderType;
  fileName: string;
  mimeType: string;
  totalSize: number;
  fallbackUsed?: boolean;
}

export interface ChunkedUploadOptions {
  file: File;
  context: UploadContext;
  ideaId?: string | null;
  onProgress: (event: UploadProgressEvent) => void;
}

export interface ChunkedUploadHandle {
  promise: Promise<ChunkedUploadResult>;
  pause: () => void;
  resume: () => void;
  abort: () => void;
}

interface InitResponse {
  data: {
    sessionId: string;
    provider: StorageProviderType;
    uploadMode: "tus" | "proxied_chunk";
    chunkSize: number;
    tusEndpoint?: string;
    bucketName?: string;
    storageKey?: string;
    fallbackUsed?: boolean;
  };
}

async function readImageDimensions(
  file: File,
): Promise<{ width: number | null; height: number | null }> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return { width: null, height: null };
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: null, height: null });
    };
    img.src = objectUrl;
  });
}

export function uploadFileChunked(
  options: ChunkedUploadOptions,
): ChunkedUploadHandle {
  let paused = false;
  let aborted = false;
  let activeTus: tus.Upload | null = null;
  let resumeResolver: (() => void) | null = null;

  const waitIfPaused = async () => {
    if (!paused) return;
    await new Promise<void>((resolve) => {
      resumeResolver = resolve;
    });
  };

  const run = async (): Promise<ChunkedUploadResult> => {
    const { file, context, ideaId, onProgress } = options;
    const totalBytes = file.size;

    onProgress({
      uploadedBytes: 0,
      totalBytes,
      percent: 0,
      chunkIndex: 0,
      totalChunks: 1,
      state: "initializing",
    });

    const dims = await readImageDimensions(file);

    const initRes = await fetch("/api/uploads/init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || "application/octet-stream",
        totalSize: totalBytes,
        context,
        ideaId: ideaId ?? null,
        width: dims.width,
        height: dims.height,
      }),
    });

    const initJson = (await initRes.json()) as InitResponse & {
      error?: { message?: string };
    };

    if (!initRes.ok || !initJson.data) {
      const msg = initJson.error?.message || "ไม่สามารถเริ่มอัปโหลดไฟล์ได้";
      onProgress({
        uploadedBytes: 0,
        totalBytes,
        percent: 0,
        chunkIndex: 0,
        totalChunks: 1,
        state: "error",
        error: msg,
      });
      throw new Error(msg);
    }

    const {
      sessionId,
      provider,
      uploadMode,
      chunkSize,
      tusEndpoint,
      bucketName,
      storageKey,
      fallbackUsed,
    } = initJson.data;

    const totalChunks = Math.max(1, Math.ceil(totalBytes / chunkSize));

    // Mode 1: Direct Supabase Storage TUS Resumable Upload (6 MB fixed chunks)
    if (uploadMode === "tus" && tusEndpoint && bucketName && storageKey) {
      const supabase = createBrowserSupabaseClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const accessToken = session?.access_token;
      if (!accessToken) {
        throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
      }

      await new Promise<void>((resolve, reject) => {
        const upload = new tus.Upload(file, {
          endpoint: tusEndpoint,
          retryDelays: [0, 1000, 3000, 5000],
          chunkSize,
          headers: {
            authorization: `Bearer ${accessToken}`,
            "x-upsert": "true",
          },
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,
          metadata: {
            bucketName,
            objectName: storageKey,
            contentType: file.type,
            cacheControl: "3600",
          },
          onError: (err) => {
            onProgress({
              sessionId,
              provider,
              uploadedBytes: 0,
              totalBytes,
              percent: 0,
              chunkIndex: 0,
              totalChunks,
              state: "error",
              error: err.message,
            });
            reject(err);
          },
          onProgress: (bytesUploaded, bytesTotal) => {
            const pct = Math.min(99, Math.round((bytesUploaded / bytesTotal) * 100));
            onProgress({
              sessionId,
              provider,
              uploadedBytes: bytesUploaded,
              totalBytes: bytesTotal,
              percent: pct,
              chunkIndex: Math.min(totalChunks, Math.floor(bytesUploaded / chunkSize) + 1),
              totalChunks,
              state: paused ? "paused" : "uploading",
            });
          },
          onSuccess: () => resolve(),
        });

        activeTus = upload;
        upload.start();
      });

      if (aborted) throw new Error("ยกเลิกการอัปโหลดแล้ว");

      onProgress({
        sessionId,
        provider,
        uploadedBytes: totalBytes,
        totalBytes,
        percent: 99,
        chunkIndex: totalChunks,
        totalChunks,
        state: "verifying",
      });

      const completeRes = await fetch(`/api/uploads/${sessionId}/complete`, {
        method: "POST",
      });
      const completeJson = (await completeRes.json()) as {
        error?: { message?: string };
      };
      if (!completeRes.ok) {
        const msg = completeJson.error?.message || "ตรวจสอบไฟล์ไม่ผ่าน";
        onProgress({
          sessionId,
          provider,
          uploadedBytes: 0,
          totalBytes,
          percent: 0,
          chunkIndex: 0,
          totalChunks,
          state: "error",
          error: msg,
        });
        throw new Error(msg);
      }
    } else {
      // Mode 2: Google Drive Proxied Chunked Resumable Upload (default 2 MB chunks with resume & retry)
      let currentOffset = 0;

      while (currentOffset < totalBytes) {
        if (aborted) {
          await fetch(`/api/uploads/${sessionId}`, { method: "DELETE" }).catch(
            () => {},
          );
          throw new Error("ยกเลิกการอัปโหลดแล้ว");
        }
        await waitIfPaused();

        const ranges = computeChunkRanges(totalBytes, chunkSize, currentOffset);
        const currentRange = ranges[0];
        if (!currentRange) break;

        const slice = file.slice(currentRange.start, currentRange.end + 1);
        let uploaded = false;
        let lastError = "อัปโหลดชิ้นไฟล์ไม่สำเร็จ";

        for (let attempt = 0; attempt < 3; attempt++) {
          if (aborted) break;
          await waitIfPaused();

          onProgress({
            sessionId,
            provider,
            uploadedBytes: currentOffset,
            totalBytes,
            percent: Math.min(99, Math.round((currentOffset / totalBytes) * 100)),
            chunkIndex: currentRange.index + 1,
            totalChunks,
            state: "uploading",
          });

          try {
            const res = await fetch(`/api/uploads/${sessionId}/chunk`, {
              method: "PUT",
              headers: {
                "Content-Type": "application/octet-stream",
                "Content-Range": `bytes ${currentRange.start}-${currentRange.end}/${totalBytes}`,
              },
              body: slice,
            });

            const json = (await res.json()) as {
              data?: { completed: boolean; uploadedBytes: number };
              error?: { code?: string; message?: string };
            };

            if (res.ok && json.data) {
              currentOffset = json.data.uploadedBytes;
              uploaded = true;
              break;
            }

            // Do not retry deterministic 4xx client validation failures (e.g. magic bytes)
            if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
              throw new Error(json.error?.message || lastError);
            }

            lastError = json.error?.message || `HTTP ${res.status}`;
          } catch (err) {
            if (
              err instanceof Error &&
              (err.message.includes("ประเภทไฟล์") ||
                err.message.includes("signature") ||
                err.message.includes("เนื้อหาไฟล์"))
            ) {
              throw err;
            }
            lastError = err instanceof Error ? err.message : lastError;
          }

          // Query server/Google Drive confirmed offset before retrying
          await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
          try {
            const statusRes = await fetch(`/api/uploads/${sessionId}/status`);
            if (statusRes.ok) {
              const statusJson = (await statusRes.json()) as {
                data?: { uploadedBytes: number };
              };
              if (typeof statusJson.data?.uploadedBytes === "number") {
                currentOffset = statusJson.data.uploadedBytes;
                if (currentOffset > currentRange.end) {
                  uploaded = true;
                  break;
                }
              }
            }
          } catch {
            // Continue retry
          }
        }

        if (!uploaded) {
          onProgress({
            sessionId,
            provider,
            uploadedBytes: currentOffset,
            totalBytes,
            percent: Math.round((currentOffset / totalBytes) * 100),
            chunkIndex: currentRange.index + 1,
            totalChunks,
            state: "error",
            error: lastError,
          });
          throw new Error(lastError);
        }
      }
    }

    onProgress({
      sessionId,
      provider,
      uploadedBytes: totalBytes,
      totalBytes,
      percent: 100,
      chunkIndex: totalChunks,
      totalChunks,
      state: "completed",
    });

    return {
      sessionId,
      provider,
      fileName: file.name,
      mimeType: file.type,
      totalSize: totalBytes,
      fallbackUsed,
    };
  };

  return {
    promise: run(),
    pause: () => {
      paused = true;
      activeTus?.abort(false).catch(() => {});
    },
    resume: () => {
      paused = false;
      activeTus?.start();
      if (resumeResolver) {
        const fn = resumeResolver;
        resumeResolver = null;
        fn();
      }
    },
    abort: () => {
      aborted = true;
      paused = false;
      activeTus?.abort(true).catch(() => {});
      if (resumeResolver) {
        const fn = resumeResolver;
        resumeResolver = null;
        fn();
      }
    },
  };
}
