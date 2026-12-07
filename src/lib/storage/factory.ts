import type { ResolvedSystemSettings } from "@/lib/settings/service";
import type { StorageProviderType } from "@/types/database";
import { GoogleDriveStorageProvider } from "./google-drive-provider";
import { SupabaseStorageProvider } from "./supabase-provider";
import type {
  InitResumableParams,
  InitResumableResult,
  StorageProvider,
} from "./types";

export function getStorageProvider(
  provider: StorageProviderType,
  settings: ResolvedSystemSettings,
): StorageProvider {
  if (provider === "google_drive") {
    return new GoogleDriveStorageProvider(settings);
  }
  return new SupabaseStorageProvider();
}

export async function initUploadWithFallback(
  settings: ResolvedSystemSettings,
  params: InitResumableParams,
  providerOverrides?: Partial<Record<StorageProviderType, StorageProvider>>,
): Promise<InitResumableResult> {
  const primaryType = settings.storage_provider;
  const primary =
    providerOverrides?.[primaryType] ?? getStorageProvider(primaryType, settings);

  try {
    return await primary.initResumableUpload(params);
  } catch (err) {
    if (
      primaryType === "google_drive" &&
      settings.storage_fallback_enabled
    ) {
      const reason =
        err instanceof Error ? err.message : "Google Drive init failed";
      console.warn(
        "[Storage] Google Drive upload init failed, falling back to Supabase Storage:",
        reason,
      );
      const fallback =
        providerOverrides?.supabase ?? getStorageProvider("supabase", settings);
      const result = await fallback.initResumableUpload(params);
      return {
        ...result,
        fallbackUsed: true,
        fallbackReason: reason,
      };
    }
    throw err;
  }
}
