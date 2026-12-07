import { requireAuth } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/errors";
import { getPublicSystemSettings } from "@/lib/settings/service";

export async function GET() {
  try {
    const { user } = await requireAuth({ allowForcePasswordChange: true });
    const settings = await getPublicSystemSettings();
    return jsonOk({ user, settings });
  } catch (err) {
    return jsonError(err);
  }
}
