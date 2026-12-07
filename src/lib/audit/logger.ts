import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { ActivityAction } from "@/types/database";

export interface LogActivityParams {
  actorId: string | null;
  action: ActivityAction;
  targetType?: string | null;
  targetId?: string | null;
  metadata?: Record<string, unknown>;
  request?: Request;
}

export async function logActivity(params: LogActivityParams): Promise<void> {
  try {
    const admin = createAdminSupabaseClient();
    const ipHeader =
      params.request?.headers.get("x-forwarded-for") ??
      params.request?.headers.get("x-real-ip") ??
      null;
    const ipAddress = ipHeader ? ipHeader.split(",")[0]?.trim() ?? null : null;
    const userAgent = params.request?.headers.get("user-agent")?.slice(0, 300) ?? null;

    await admin.from("activity_logs").insert({
      actor_id: params.actorId,
      action: params.action,
      target_type: params.targetType ?? null,
      target_id: params.targetId ?? null,
      metadata: params.metadata ?? {},
      ip_address: ipAddress,
      user_agent: userAgent,
    });
  } catch (err) {
    console.error("[ActivityLog] Failed to record activity:", err);
  }
}
