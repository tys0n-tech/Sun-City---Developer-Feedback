import { getOptionalSession } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/errors";
import { logActivity } from "@/lib/audit/logger";

export async function POST(request: Request) {
  try {
    const session = await getOptionalSession();
    if (session) {
      await logActivity({
        actorId: session.user.id,
        action: "logout",
        targetType: "user",
        targetId: session.user.id,
        request,
      });
      await session.supabase.auth.signOut();
    }
    return jsonOk({ ok: true });
  } catch (err) {
    return jsonError(err);
  }
}
