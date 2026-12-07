import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { getServerEnv } from "@/lib/env";
import { getSystemSettings, updateSystemSettings } from "@/lib/settings/service";
import { OAUTH_STATE_COOKIE, verifyOAuthStateCookie } from "@/lib/admin/helpers";
import { clearGoogleDriveTokenCache } from "@/lib/storage/google-drive-auth";
import { logActivity } from "@/lib/audit/logger";

export async function GET(request: Request) {
  const env = getServerEnv();
  const settingsUrl = new URL("/admin/settings", env.appUrl);

  const redirectClearingCookie = (target: URL) => {
    const res = NextResponse.redirect(target);
    res.cookies.set(OAUTH_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 0,
      path: "/api/admin/settings/google-drive/oauth",
    });
    return res;
  };

  try {
    const { user } = await requireRole(["super_admin"]);
    const url = new URL(request.url);
    const code = url.searchParams.get("code") ?? "";
    const state = url.searchParams.get("state") ?? "";
    const oauthErr = url.searchParams.get("error");

    if (oauthErr) {
      settingsUrl.searchParams.set("driveError", oauthErr);
      return redirectClearingCookie(settingsUrl);
    }

    const cookieStore = await cookies();
    const stateCookie = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
    if (
      !verifyOAuthStateCookie(
        state,
        stateCookie,
        user.id,
        env.settingsEncryptionKey,
      )
    ) {
      settingsUrl.searchParams.set("driveError", "invalid_oauth_state");
      return redirectClearingCookie(settingsUrl);
    }

    const settings = await getSystemSettings(true);
    const redirectUri = `${env.appUrl}/api/admin/settings/google-drive/oauth/callback`;

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: settings.google_drive_oauth_client_id,
        client_secret: settings.google_drive_oauth_client_secret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.refresh_token) {
      settingsUrl.searchParams.set(
        "driveError",
        tokenJson.error_description || "missing_refresh_token",
      );
      return redirectClearingCookie(settingsUrl);
    }

    let accountEmail = "";
    if (tokenJson.access_token) {
      const userRes = await fetch(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        },
      );
      if (userRes.ok) {
        const info = (await userRes.json()) as { email?: string };
        accountEmail = info.email ?? "";
      }
    }

    await updateSystemSettings(
      {
        google_drive_auth_mode: "oauth",
        google_drive_oauth_refresh_token: tokenJson.refresh_token,
        google_drive_oauth_account_email: accountEmail,
      },
      user.id,
    );
    clearGoogleDriveTokenCache();

    await logActivity({
      actorId: user.id,
      action: "settings_updated",
      targetType: "system_settings",
      metadata: {
        googleDriveOAuthConnected: true,
        accountEmail,
      },
      request,
    });

    settingsUrl.searchParams.set("drive", "connected");
    return redirectClearingCookie(settingsUrl);
  } catch (err) {
    console.error("[Google Drive OAuth Callback Error]", err);
    settingsUrl.searchParams.set("driveError", "callback_failed");
    return redirectClearingCookie(settingsUrl);
  }
}
