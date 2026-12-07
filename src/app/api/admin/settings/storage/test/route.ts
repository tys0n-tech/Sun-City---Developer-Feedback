import { requireRole } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/errors";
import { getSystemSettings } from "@/lib/settings/service";
import { getStorageProvider } from "@/lib/storage/factory";
import { clearGoogleDriveTokenCache } from "@/lib/storage/google-drive-auth";
import type { StorageProviderType } from "@/types/database";

export async function POST(request: Request) {
  try {
    await requireRole(["super_admin"]);
    const body = (await request.json().catch(() => ({}))) as {
      provider?: StorageProviderType;
    };

    clearGoogleDriveTokenCache();
    const settings = await getSystemSettings(true);
    const targetProvider: StorageProviderType =
      body.provider === "google_drive" || body.provider === "supabase"
        ? body.provider
        : settings.storage_provider;

    const provider = getStorageProvider(targetProvider, settings);
    const result = await provider.healthCheck();

    return jsonOk({ result });
  } catch (err) {
    return jsonError(err);
  }
}
