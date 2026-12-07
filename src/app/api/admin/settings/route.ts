import { requireRole } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/errors";
import { adminSettingsSchema } from "@/lib/validation/schemas";
import {
  getPublicSystemSettings,
  updateSystemSettings,
} from "@/lib/settings/service";
import { normalizeDriveChunkSize } from "@/lib/upload/chunk-math";
import { clearGoogleDriveTokenCache } from "@/lib/storage/google-drive-auth";
import { logActivity } from "@/lib/audit/logger";

export async function GET() {
  try {
    await requireRole(["super_admin"]);
    const settings = await getPublicSystemSettings();
    return jsonOk({ settings });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireRole(["super_admin"]);
    const body = await request.json();
    const input = adminSettingsSchema.parse(body);

    const normalized = {
      ...input,
      ...(input.google_drive_chunk_size_bytes !== undefined
        ? {
            google_drive_chunk_size_bytes: normalizeDriveChunkSize(
              input.google_drive_chunk_size_bytes,
            ),
          }
        : {}),
    };

    const settings = await updateSystemSettings(normalized, user.id);
    clearGoogleDriveTokenCache();

    await logActivity({
      actorId: user.id,
      action: "settings_updated",
      targetType: "system_settings",
      metadata: {
        keys: Object.keys(input).filter((k) => !k.includes("secret") && !k.includes("json")),
        updatedSecrets: Object.keys(input).filter(
          (k) => k.includes("secret") || k.includes("json"),
        ),
      },
      request,
    });

    return jsonOk({ settings });
  } catch (err) {
    return jsonError(err);
  }
}
