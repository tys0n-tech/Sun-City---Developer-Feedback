import { requireRole } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/errors";
import { updateSystemSettings } from "@/lib/settings/service";
import { clearGoogleDriveTokenCache } from "@/lib/storage/google-drive-auth";
import { logActivity } from "@/lib/audit/logger";

export async function POST(request: Request) {
  try {
    const { user } = await requireRole(["super_admin"]);
    const settings = await updateSystemSettings(
      {
        google_drive_oauth_refresh_token: null,
        google_drive_oauth_account_email: "",
      },
      user.id,
    );
    clearGoogleDriveTokenCache();

    await logActivity({
      actorId: user.id,
      action: "settings_updated",
      targetType: "system_settings",
      metadata: { googleDriveOAuthDisconnected: true },
      request,
    });

    return jsonOk({ settings });
  } catch (err) {
    return jsonError(err);
  }
}
