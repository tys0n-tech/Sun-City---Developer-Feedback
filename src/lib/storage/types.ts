import type { StorageProviderType, UploadContext } from "@/types/database";

export interface InitResumableParams {
  sessionId: string;
  userId: string;
  context: UploadContext;
  fileName: string;
  mimeType: string;
  totalSize: number;
}

export interface InitResumableResult {
  provider: StorageProviderType;
  uploadMode: "tus" | "proxied_chunk";
  chunkSize: number;
  storageKey: string | null;
  externalSessionUri?: string | null;
  tusEndpoint?: string;
  bucketName?: string;
  fallbackUsed?: boolean;
  fallbackReason?: string;
}

export interface UploadChunkParams {
  sessionUri: string;
  chunk: Uint8Array;
  start: number;
  end: number;
  totalSize: number;
  declaredMime: string;
  allowedMimes: string[];
}

export interface UploadChunkResult {
  completed: boolean;
  uploadedBytes: number;
  storageKey?: string;
}

export interface VerifyObjectParams {
  storageKey: string;
  declaredMime: string;
  allowedMimes: string[];
  expectedSize?: number;
}

export interface ResumableOffsetStatus {
  uploadedBytes: number;
  completed: boolean;
  storageKey?: string;
}

export interface ReadStreamResult {
  stream?: ReadableStream<Uint8Array>;
  redirectUrl?: string;
  contentType: string;
  contentLength?: number;
}

export interface StorageHealthResult {
  ok: boolean;
  provider: StorageProviderType;
  message: string;
  details?: Record<string, unknown>;
}

export interface StorageProvider {
  readonly provider: StorageProviderType;
  initResumableUpload(params: InitResumableParams): Promise<InitResumableResult>;
  uploadChunk?(params: UploadChunkParams): Promise<UploadChunkResult>;
  queryResumableOffset?(
    sessionUri: string,
    totalSize: number,
  ): Promise<ResumableOffsetStatus>;
  verifyUploadedObject?(params: VerifyObjectParams): Promise<void>;
  getReadStream(storageKey: string, mimeType: string): Promise<ReadStreamResult>;
  deleteObject(storageKey: string): Promise<void>;
  healthCheck(): Promise<StorageHealthResult>;
}
