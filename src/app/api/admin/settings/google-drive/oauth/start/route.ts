import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { AppError, jsonError } from "@/lib/errors";
import { getServerEnv } from "@/lib/env";
import { getSystemSettings } from "@/lib/settings/service";
import { OAUTH_STATE_COOKIE, signOAuthState } from "@/lib/admin/helpers";

export async function GET() {
  try {
    const { user } = await requireRole(["super_admin"]);
    const settings = await getSystemSettings(true);
    const env = getServerEnv();

    if (
      !settings.google_drive_oauth_client_id ||
      !settings.google_drive_oauth_client_secret
    ) {
      throw new AppError(
        "OAUTH_NOT_CONFIGURED",
        "กรุณาบันทึก Google OAuth Client ID และ Client Secret ก่อนกดเชื่อมต่อ",
        400,
      );
    }

    const { state, cookieValue } = signOAuthState(
      user.id,
      env.settingsEncryptionKey,
    );

    const redirectUri = `${env.appUrl}/api/admin/settings/google-drive/oauth/callback`;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", settings.google_drive_oauth_client_id);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set(
      "scope",
      "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.metadata.readonly https://www.googleapis.com/auth/userinfo.email",
    );
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
    authUrl.searchParams.set("state", state);

    const response = NextResponse.redirect(authUrl.toString());
    response.cookies.set(OAUTH_STATE_COOKIE, cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 600,
      path: "/api/admin/settings/google-drive/oauth",
    });

    return response;
  } catch (err) {
    return jsonError(err);
  }
}
